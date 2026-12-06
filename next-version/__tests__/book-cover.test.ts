/**
 * The cover routes:
 *
 * - GET /api/books/<id>/covers/<file>, a shelved book's cover, stored in MySQL
 *   through Flask, fetched from Open Library the first time;
 * - PUT and DELETE /api/books/<id>/cover, the user's own uploaded cover;
 * - GET /api/books/covers/<file>, a search hit's cover, passed through.
 *
 * `fetch` is mocked, so nothing reaches Flask or Open Library.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetCoverFetches } from "@/lib/cover-sources";
import { bookCoverUrl, coverKey, coverUrl } from "@/lib/cover-url";

let cookieJar: Map<string, string>;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined,
  }),
  headers: async () => new Headers(),
}));

const stored = await import("@/app/api/books/[id]/covers/[file]/route");
const upload = await import("@/app/api/books/[id]/cover/route");
const passthrough = await import("@/app/api/books/covers/[file]/route");

const FLASK = "http://flask:3000";
const OPEN_LIBRARY = "https://covers.openlibrary.org/b/id/";
const GOOGLE = "https://books.google.com/books/content";

const fetchMock = vi.fn();

function jpeg(size = 100, fill = 1) {
  return new Response(new Uint8Array(size).fill(fill), {
    status: 200,
    headers: { "content-type": "image/jpeg" },
  });
}

function json(status: number, body: unknown = {}, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...extra },
  });
}

/**
 * Routes the mocked fetch by URL: `flask` answers anything sent to Flask,
 * `openLibrary` anything sent to covers.openlibrary.org, `google` anything
 * sent to books.google.com.
 */
function serve({
  flask = () => json(404),
  openLibrary = () => jpeg(),
  google = () => jpeg(),
}: {
  flask?: (url: string, init: RequestInit) => Response | Promise<Response>;
  openLibrary?: (url: string) => Response | Promise<Response>;
  google?: (url: string) => Response | Promise<Response>;
}) {
  fetchMock.mockImplementation(async (url: string, init: RequestInit = {}) => {
    if (url.startsWith(FLASK)) return flask(url, init);
    if (url.startsWith(OPEN_LIBRARY)) return openLibrary(url);
    if (url.startsWith(GOOGLE)) return google(url);
    throw new Error(`unexpected fetch ${url}`);
  });
}

function calls(prefix: string) {
  return fetchMock.mock.calls.filter(([url]) => String(url).startsWith(prefix));
}

function getStored(id: string, file: string) {
  return stored.GET(new Request(`http://localhost:5000/api/books/${id}/covers/${file}`), {
    params: Promise.resolve({ id, file }),
  });
}

function getPassthrough(file: string) {
  return passthrough.GET(new Request(`http://localhost:5000/api/books/covers/${file}`), {
    params: Promise.resolve({ file }),
  });
}

beforeEach(() => {
  resetCoverFetches();
  cookieJar = new Map([["access_token", "token"]]);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a shelved book's cover", () => {
  it("refuses a caller with no session, without fetching", async () => {
    cookieJar.clear();
    const res = await getStored("7", "8236472-M.jpg");
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["7", "abc-M.jpg"],
    ["7", "0-M.jpg"],
    ["7", "1-X.jpg"],
    ["7", "1-M.png"],
    ["7", "4294967296-M.jpg"],
    ["7", "upload-0.jpg"],
    ["7", "g-has.dot-M.jpg"],
    ["7", "g-123456789012345678901-M.jpg"],
    ["0", "1-M.jpg"],
    ["x", "1-M.jpg"],
  ])("answers 404 for what is not a cover (%s, %s)", async (id, file) => {
    const res = await getStored(id, file);
    expect(res.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("serves a stored cover from Flask, without asking Open Library", async () => {
    serve({ flask: () => jpeg(100, 7) });

    const res = await getStored("7", "8236472-M.jpg");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toContain("immutable");
    expect(res.headers.get("X-Cover-Source")).toBe("stored");
    expect(new Uint8Array(await res.arrayBuffer())[0]).toBe(7);

    const [[url, init]] = fetchMock.mock.calls;
    // The key goes along, so Flask never answers an old URL with a new cover.
    expect(url).toBe(`${FLASK}/books/7/cover/M?cover=8236472`);
    expect(init.headers.Authorization).toBe("Bearer token");
    expect(calls(OPEN_LIBRARY)).toHaveLength(0);
  });

  it("fetches a cover Flask lacks from Open Library and hands it to Flask", async () => {
    serve({
      flask: (_url, init) => (init.method === "PUT" ? new Response(null, { status: 204 }) : json(404)),
      openLibrary: () => jpeg(100, 9),
    });

    const res = await getStored("7", "8236472-L.jpg");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Cover-Source")).toBe("openlibrary");
    expect(res.headers.get("Cache-Control")).toContain("immutable");
    expect(new Uint8Array(await res.arrayBuffer())[0]).toBe(9);

    const [[olUrl, olInit]] = calls(OPEN_LIBRARY);
    expect(olUrl).toBe(`${OPEN_LIBRARY}8236472-L.jpg?default=false`);
    expect(olInit.headers).toEqual({ "User-Agent": "Namu/1.0" });

    const put = calls(FLASK).find(([, init]) => init?.method === "PUT")!;
    expect(put[0]).toBe(`${FLASK}/books/7/cover/L?cover=8236472`);
    expect(put[1].headers["Content-Type"]).toBe("image/jpeg");
    expect(put[1].headers.Authorization).toBe("Bearer token");
    expect(new Uint8Array(put[1].body)[0]).toBe(9);
  });

  it("still serves the image when Flask will not keep it", async () => {
    serve({
      flask: (_url, init) => (init.method === "PUT" ? json(409, { error: "no" }) : json(404)),
    });
    const res = await getStored("7", "8236472-M.jpg");
    expect(res.status).toBe(200);
  });

  it("still serves Open Library's image when Flask is unreachable", async () => {
    serve({
      flask: () => {
        throw new TypeError("fetch failed");
      },
    });
    const res = await getStored("7", "8236472-M.jpg");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Cover-Source")).toBe("openlibrary");
  });

  it("passes on Flask's 401, without asking Open Library", async () => {
    serve({ flask: () => json(401, { msg: "Token has expired" }) });
    const res = await getStored("7", "8236472-M.jpg");
    expect(res.status).toBe(401);
    expect(calls(OPEN_LIBRARY)).toHaveLength(0);
  });

  it("passes on a refreshed token", async () => {
    serve({
      flask: () => {
        const res = jpeg();
        res.headers.set("Set-Cookie", "access_token=fresh; Path=/; HttpOnly");
        return res;
      },
    });
    const res = await getStored("7", "8236472-M.jpg");
    expect(res.headers.get("set-cookie")).toContain("access_token=fresh");
  });

  it("answers 404 for a day for a cover Open Library does not have, storing nothing", async () => {
    serve({ openLibrary: () => new Response(null, { status: 404 }) });

    const res = await getStored("7", "999999999-M.jpg");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=86400");
    expect(calls(FLASK).some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  it.each([
    ["a server error", () => new Response("oops", { status: 503 })],
    ["something that is not an image", () =>
      new Response("<html>", { status: 200, headers: { "content-type": "text/html" } })],
    ["an empty image", () => jpeg(0)],
  ])("passes on %s as a 502 and stores nothing", async (_label, reply) => {
    serve({ openLibrary: reply });

    const res = await getStored("7", "8236472-M.jpg");
    expect(res.status).toBe(502);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(calls(FLASK).some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  it("passes on an unreachable Open Library as a 502", async () => {
    serve({
      openLibrary: () => {
        throw new DOMException("timed out", "TimeoutError");
      },
    });
    expect((await getStored("7", "8236472-M.jpg")).status).toBe(502);
  });

  it("shares one Open Library fetch between requests for the same cover", async () => {
    let release!: (r: Response) => void;
    const pending = new Promise<Response>((resolve) => (release = resolve));
    serve({
      flask: (_url, init) => (init.method === "PUT" ? new Response(null, { status: 204 }) : json(404)),
      openLibrary: () => pending,
    });

    const both = Promise.all([getStored("7", "8236472-M.jpg"), getStored("7", "8236472-M.jpg")]);
    await new Promise((r) => setTimeout(r, 10));
    release(jpeg());

    expect((await both).map((r) => r.status)).toEqual([200, 200]);
    expect(calls(OPEN_LIBRARY)).toHaveLength(1);
  });

  it("serves an uploaded cover from Flask", async () => {
    serve({ flask: () => jpeg(50, 3) });

    const res = await getStored("7", "upload-2.jpg");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("immutable");
    expect(fetchMock.mock.calls[0][0]).toBe(`${FLASK}/books/7/cover/upload`);
  });

  it("answers 404 for a missing upload, never asking Open Library", async () => {
    serve({});
    const res = await getStored("7", "upload-2.jpg");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(calls(OPEN_LIBRARY)).toHaveLength(0);
  });
});

describe("Google Books covers", () => {
  it("fetches a volume's cover from Google, sized, and hands it to Flask", async () => {
    serve({
      flask: (_url, init) => (init.method === "PUT" ? new Response(null, { status: 204 }) : json(404)),
      google: () => jpeg(100, 3),
    });

    const res = await getStored("7", "g-jdbf0QEACAAJ-M.jpg");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Cover-Source")).toBe("google");

    const [[googleUrl]] = calls(GOOGLE);
    expect(googleUrl).toBe(
      "https://books.google.com/books/content?id=jdbf0QEACAAJ" +
        "&printsec=frontcover&img=1&zoom=1&fife=w400",
    );
    expect(calls(FLASK)[0][0]).toBe(`${FLASK}/books/7/cover/M?cover=g-jdbf0QEACAAJ`);
    const put = calls(FLASK).find(([, init]) => init?.method === "PUT")!;
    expect(put[0]).toBe(`${FLASK}/books/7/cover/M?cover=g-jdbf0QEACAAJ`);
    expect(calls(OPEN_LIBRARY)).toHaveLength(0);
  });

  it("treats Google's 'image not available' picture as no cover, storing nothing", async () => {
    serve({
      google: () =>
        new Response(new Uint8Array(1269), { status: 200, headers: { "content-type": "image/png" } }),
    });

    const res = await getStored("7", "g-AAAAAAAAAAAA-S.jpg");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=86400");
    expect(calls(FLASK).some(([, init]) => init?.method === "PUT")).toBe(false);
  });

  it("passes a search hit's Google cover through", async () => {
    serve({ google: () => jpeg(10, 5) });
    const res = await getPassthrough("g-jdbf0QEACAAJ-L.jpg");
    expect(res.status).toBe(200);
    expect(calls(GOOGLE)[0][0]).toContain("fife=w800");
    expect(calls(FLASK)).toHaveLength(0);
  });
});

describe("Calibre covers", () => {
  const CALIBRE = "http://calibre.lan:8081";

  afterEach(() => {
    delete process.env.CALIBRE_URL;
    delete process.env.CALIBRE_LIBRARY;
  });

  it("fetches a sized thumbnail from the configured library and hands it to Flask", async () => {
    process.env.CALIBRE_URL = `${CALIBRE}/`;
    process.env.CALIBRE_LIBRARY = "Biblioteca_do_calibre";
    fetchMock.mockImplementation(async (url: string, init: RequestInit = {}) => {
      if (url.startsWith(FLASK)) {
        return init.method === "PUT" ? new Response(null, { status: 204 }) : json(404);
      }
      if (url.startsWith(CALIBRE)) return jpeg(100, 6);
      throw new Error(`unexpected fetch ${url}`);
    });

    const res = await getStored("7", "c-146-M.jpg");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Cover-Source")).toBe("calibre");
    expect(calls(CALIBRE)[0][0]).toBe(
      `${CALIBRE}/get/thumb/146/Biblioteca_do_calibre?sz=400x600`,
    );
    const put = calls(FLASK).find(([, init]) => init?.method === "PUT")!;
    expect(put[0]).toBe(`${FLASK}/books/7/cover/M?cover=c-146`);
  });

  it("leaves the library out of the URL when none is named", async () => {
    process.env.CALIBRE_URL = CALIBRE;
    fetchMock.mockImplementation(async (url: string) =>
      url.startsWith(CALIBRE) ? jpeg() : json(404),
    );
    await getPassthrough("c-146-S.jpg");
    expect(calls(CALIBRE)[0][0]).toBe(`${CALIBRE}/get/thumb/146?sz=160x240`);
  });

  it("answers 404, asking nothing, when no Calibre server is configured", async () => {
    serve({});
    const res = await getPassthrough("c-146-M.jpg");
    expect(res.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["c-0-M.jpg", "c-abc-M.jpg", "c-4294967296-M.jpg"])("refuses %s", async (file) => {
    expect((await getPassthrough(file)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("cover URLs", () => {
  const book = { id: 7, cover_id: null, google_cover_id: null, calibre_id: null, cover_upload: null };

  it("names a cover by Calibre's id, else Open Library's, else Google's, else none", () => {
    const none = { cover_id: null, google_cover_id: null, calibre_id: null };
    expect(coverKey({ ...none, cover_id: 8236472, google_cover_id: "x", calibre_id: 146 })).toBe("c-146");
    expect(coverKey({ ...none, cover_id: 8236472, google_cover_id: "jdbf0QEACAAJ" })).toBe("8236472");
    expect(coverKey({ ...none, google_cover_id: "jdbf0QEACAAJ" })).toBe("g-jdbf0QEACAAJ");
    expect(coverKey(none)).toBeNull();
    expect(coverUrl("g-jdbf0QEACAAJ", "L")).toBe("/api/books/covers/g-jdbf0QEACAAJ-L.jpg");
  });

  it("gives a shelved book its upload first, then its source's cover, else none", () => {
    expect(bookCoverUrl({ ...book, cover_id: 8236472, google_cover_id: "x", cover_upload: 3 }, "M"))
      .toBe("/api/books/7/covers/upload-3.jpg");
    expect(bookCoverUrl({ ...book, cover_id: 8236472, calibre_id: 146 }, "L"))
      .toBe("/api/books/7/covers/c-146-L.jpg");
    expect(bookCoverUrl({ ...book, cover_id: 8236472, google_cover_id: "x" }, "M"))
      .toBe("/api/books/7/covers/8236472-M.jpg");
    expect(bookCoverUrl({ ...book, google_cover_id: "jdbf0QEACAAJ" }, "S"))
      .toBe("/api/books/7/covers/g-jdbf0QEACAAJ-S.jpg");
    expect(bookCoverUrl(book, "L")).toBeNull();
  });
});

describe("uploading a cover", () => {
  function put(body: Uint8Array<ArrayBuffer>, type = "image/jpeg") {
    return upload.PUT(
      new Request("http://localhost:5000/api/books/7/cover", {
        method: "PUT",
        headers: { "Content-Type": type },
        body,
      }),
      { params: Promise.resolve({ id: "7" }) },
    );
  }

  it("forwards the image bytes, their type and the token, and returns Flask's answer", async () => {
    serve({ flask: () => json(200, { book: { id: 7, cover_upload: 1 } }) });

    const res = await put(new Uint8Array([0xff, 0xd8, 0xff, 5]));
    expect(res.status).toBe(200);
    expect((await res.json()).book.cover_upload).toBe(1);

    const [[url, init]] = fetchMock.mock.calls;
    expect(url).toBe(`${FLASK}/books/7/cover/upload`);
    expect(init.method).toBe("PUT");
    expect(init.headers["Content-Type"]).toBe("image/jpeg");
    expect(init.headers.Authorization).toBe("Bearer token");
    expect([...new Uint8Array(init.body)]).toEqual([0xff, 0xd8, 0xff, 5]);
  });

  it("passes on Flask's refusal as it came", async () => {
    serve({ flask: () => json(400, { error: "Expected a JPEG of at most 2 MB" }) });
    const res = await put(new Uint8Array([1, 2, 3]), "image/png");
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("JPEG");
  });

  it("refuses a caller with no session, without calling Flask", async () => {
    cookieJar.clear();
    expect((await put(new Uint8Array([1]))).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards a removal", async () => {
    serve({ flask: () => json(200, { book: { id: 7, cover_upload: null } }) });
    const res = await upload.DELETE(
      new Request("http://localhost:5000/api/books/7/cover", { method: "DELETE" }),
      { params: Promise.resolve({ id: "7" }) },
    );
    expect(res.status).toBe(200);
    const [[url, init]] = fetchMock.mock.calls;
    expect(url).toBe(`${FLASK}/books/7/cover/upload`);
    expect(init.method).toBe("DELETE");
  });
});

describe("a search hit's cover", () => {
  it("refuses a caller with no session", async () => {
    cookieJar.clear();
    expect((await getPassthrough("8236472-M.jpg")).status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["abc-M.jpg", "upload-1.jpg", "01-M.jpg"])("answers 404 for %s", async (file) => {
    expect((await getPassthrough(file)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes Open Library's image through, never touching Flask", async () => {
    serve({ openLibrary: () => jpeg(10, 4) });

    const res = await getPassthrough("8236472-S.jpg");
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toContain("immutable");
    expect(new Uint8Array(await res.arrayBuffer())[0]).toBe(4);
    expect(calls(FLASK)).toHaveLength(0);
  });

  it("passes on a missing cover as a 404 for a day", async () => {
    serve({ openLibrary: () => new Response(null, { status: 404 }) });
    const res = await getPassthrough("999999999-M.jpg");
    expect(res.status).toBe(404);
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=86400");
  });
});
