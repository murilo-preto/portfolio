/**
 * The cover cache (lib/cover-cache.ts) through its route,
 * GET /api/books/covers/<id>-<size>.jpg.
 *
 * `fetch` is mocked, so nothing reaches Open Library; the cache writes to a
 * fresh temporary directory per test.
 */
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm, utimes } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MISSING_TTL_MS, resetCoverCacheState } from "@/lib/cover-cache";
import { coverKey, coverUrl } from "@/lib/cover-url";

let cookieJar: Map<string, string>;

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined,
  }),
}));

const { GET } = await import("@/app/api/books/covers/[file]/route");

let dir: string;
const fetchMock = vi.fn();

function jpeg(size = 100, fill = 1) {
  return new Response(new Uint8Array(size).fill(fill), {
    status: 200,
    headers: { "content-type": "image/jpeg" },
  });
}

function get(file: string) {
  return GET(new Request(`http://localhost:5000/api/books/covers/${file}`), {
    params: Promise.resolve({ file }),
  });
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "cover-cache-test-"));
  process.env.COVER_CACHE_DIR = dir;
  delete process.env.COVER_CACHE_MAX_MB;
  resetCoverCacheState();
  cookieJar = new Map([["access_token", "token"]]);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

describe("cover cache route", () => {
  it("refuses a caller with no session, without fetching", async () => {
    cookieJar.clear();
    const res = await get("8236472-M.jpg");
    expect(res.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(["abc-M.jpg", "0-M.jpg", "1-X.jpg", "1-M.png", "4294967296-M.jpg", "01-M.jpg"])(
    "answers 404 for a name that is not a cover (%s)",
    async (file) => {
      const res = await get(file);
      expect(res.status).toBe(404);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("fetches a cover once, then serves it from disk", async () => {
    fetchMock.mockResolvedValueOnce(jpeg(100, 7));

    const first = await get("8236472-M.jpg");
    expect(first.status).toBe(200);
    expect(first.headers.get("X-Cover-Cache")).toBe("miss");
    expect(first.headers.get("Content-Type")).toBe("image/jpeg");
    expect(first.headers.get("Cache-Control")).toContain("immutable");
    expect(new Uint8Array(await first.arrayBuffer())[0]).toBe(7);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://covers.openlibrary.org/b/id/8236472-M.jpg?default=false");
    expect(init.headers).toEqual({ "User-Agent": "Namu/1.0" });

    const second = await get("8236472-M.jpg");
    expect(second.headers.get("X-Cover-Cache")).toBe("hit");
    expect((await second.arrayBuffer()).byteLength).toBe(100);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(existsSync(path.join(dir, "8236472-M.jpg"))).toBe(true);
  });

  it("keeps each size apart", async () => {
    fetchMock.mockImplementation(async () => jpeg());
    await get("8236472-S.jpg");
    await get("8236472-L.jpg");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("remembers a cover Open Library does not have", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));

    expect((await get("999999999-M.jpg")).status).toBe(404);
    const again = await get("999999999-M.jpg");
    expect(again.status).toBe(404);
    expect(again.headers.get("Cache-Control")).toBe("private, max-age=86400");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("asks again once a missing cover's day is up", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    await get("999999999-M.jpg");

    const old = new Date(Date.now() - MISSING_TTL_MS - 1000);
    await utimes(path.join(dir, "999999999-M.missing"), old, old);
    fetchMock.mockResolvedValueOnce(jpeg());

    expect((await get("999999999-M.jpg")).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["a server error", () => new Response("oops", { status: 503 })],
    ["something that is not an image", () =>
      new Response("<html>", { status: 200, headers: { "content-type": "text/html" } })],
    ["an empty image", () => jpeg(0)],
  ])("passes on %s as a 502 and caches nothing", async (_label, reply) => {
    fetchMock.mockImplementation(async () => reply());

    const res = await get("8236472-M.jpg");
    expect(res.status).toBe(502);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    await get("8236472-M.jpg");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(existsSync(path.join(dir, "8236472-M.jpg"))).toBe(false);
  });

  it("passes on an unreachable Open Library as a 502", async () => {
    fetchMock.mockRejectedValue(new DOMException("timed out", "TimeoutError"));
    expect((await get("8236472-M.jpg")).status).toBe(502);
  });

  it("shares one fetch between requests for the same cover", async () => {
    let release!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => (release = resolve)));

    const both = Promise.all([get("8236472-M.jpg"), get("8236472-M.jpg")]);
    await new Promise((r) => setTimeout(r, 10));
    release(jpeg());

    const statuses = (await both).map((r) => r.status);
    expect(statuses).toEqual([200, 200]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("drops the least recently used covers past its cap", async () => {
    // Five 4 KB blocks fit; the sixth cover takes it over and the prune brings
    // it down to 80%, four covers.
    process.env.COVER_CACHE_MAX_MB = String((5 * 4096) / (1024 * 1024));
    fetchMock.mockImplementation(async () => jpeg(4096));
    for (const id of [1, 2, 3, 4, 5]) await get(`${id}-S.jpg`);

    // Cover 1 was served most recently; 2 and 3 are the stalest.
    const base = Date.now() / 1000 - 1000;
    for (const [id, age] of [[2, 0], [3, 1], [4, 2], [5, 3], [1, 4]]) {
      const when = new Date((base + age * 10) * 1000);
      await utimes(path.join(dir, `${id}-S.jpg`), when, when);
    }

    await get("6-S.jpg");
    const left = (await readdir(dir)).filter((f) => f.endsWith(".jpg")).sort();
    expect(left).toEqual(["1-S.jpg", "4-S.jpg", "5-S.jpg", "6-S.jpg"]);
  });
});

describe("Google Books covers", () => {
  it("fetches a volume's cover from Google, sized, and caches it", async () => {
    fetchMock.mockResolvedValueOnce(jpeg(100, 3));

    const first = await get("g-jdbf0QEACAAJ-M.jpg");
    expect(first.status).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://books.google.com/books/content?id=jdbf0QEACAAJ" +
        "&printsec=frontcover&img=1&zoom=1&fife=w400",
    );
    expect(existsSync(path.join(dir, "g-jdbf0QEACAAJ-M.jpg"))).toBe(true);

    const second = await get("g-jdbf0QEACAAJ-M.jpg");
    expect(second.headers.get("X-Cover-Cache")).toBe("hit");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("treats Google's 'image not available' picture as no cover", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array(1269), {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
    );

    expect((await get("g-AAAAAAAAAAAA-S.jpg")).status).toBe(404);
    expect((await get("g-AAAAAAAAAAAA-S.jpg")).status).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(existsSync(path.join(dir, "g-AAAAAAAAAAAA-S.jpg"))).toBe(false);
  });

  it.each([
    "g--M.jpg",
    "g-a.b-M.jpg",
    `g-${"a".repeat(21)}-M.jpg`,
    "g-abc%2F..-M.jpg",
    "x-abc-M.jpg",
  ])("answers 404 for a name that is not a volume (%s)", async (file) => {
    expect((await get(file)).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("coverKey", () => {
  it("prefers Open Library, falls back to Google, else none", () => {
    expect(coverKey({ cover_id: 8236472, google_cover_id: "jdbf0QEACAAJ" })).toBe("8236472");
    expect(coverKey({ cover_id: null, google_cover_id: "jdbf0QEACAAJ" })).toBe("g-jdbf0QEACAAJ");
    expect(coverKey({ cover_id: null, google_cover_id: null })).toBeNull();
    expect(coverUrl("g-jdbf0QEACAAJ", "L")).toBe("/api/books/covers/g-jdbf0QEACAAJ-L.jpg");
  });
});
