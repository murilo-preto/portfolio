/**
 * Fetching cover images from their sources, the user's Calibre library, Open
 * Library and Google Books, for the cover routes.
 *
 * A shelved book's cover is kept in MySQL (Flask's book_covers table) once it
 * has been fetched, and served from there; see
 * app/api/books/[id]/covers/[file]/route.ts. A search hit's cover, for a book
 * not yet shelved, is passed straight through and not kept.
 *
 * The fetch lives in Next.js rather than Flask on purpose. A first visit to a
 * big shelf asks for dozens of covers at once; Node waits on them without
 * blocking anything, where gunicorn's eight request slots would be taken up by
 * image fetches and stall every API call behind them. Flask only stores and
 * serves the bytes.
 *
 * The upstream URL is built here from the id alone, so a request can only ever
 * reach covers.openlibrary.org, books.google.com, or the Calibre content server
 * configured in CALIBRE_URL (with CALIBRE_LIBRARY, as Flask's calibre.py reads
 * them). With no CALIBRE_URL, a Calibre cover is "missing" and the page draws
 * one.
 *
 * - Open Library answers 404 for an id with no image (because of
 *   `default=false`); Google answers 200 with an "image not available" PNG,
 *   where its covers are JPEGs. Either is "missing", passed on as a 404 for
 *   the page to draw a cover of its own, which the browser keeps for a day.
 * - Anything else that goes wrong (timeout, 5xx, not an image) is
 *   "unavailable", so the page's retry asks the source again.
 * - Concurrent requests for the same cover share one fetch.
 *
 * Server-only.
 */

export const COVER_SIZES = ["S", "M", "L"] as const;
export type CoverSize = (typeof COVER_SIZES)[number];

const MAX_COVER_ID = 4294967295;
/**
 * A cover's key (lib/cover-url.ts coverKey) and size: "8236472-M.jpg",
 * "g-jdbf0QEACAAJ-M.jpg", "c-146-M.jpg".
 */
const COVER_FILE = /^((?:c-)?[1-9]\d{0,9}|g-[A-Za-z0-9_-]{1,20})-([SML])\.jpg$/;
const UPLOAD_FILE = /^upload-([1-9]\d{0,9})\.jpg$/;

export const UPSTREAM_TIMEOUT_MS = 10_000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const USER_AGENT = "Namu/1.0";

/** Widths asked of Google for each size, near what Open Library serves. */
const GOOGLE_WIDTH: Record<CoverSize, number> = { S: 160, M: 400, L: 800 };
/** The box Calibre's thumbnail is fitted into, for each size. */
const CALIBRE_BOX: Record<CoverSize, string> = { S: "160x240", M: "400x600", L: "800x1200" };

export type CoverResult =
  | { kind: "image"; bytes: Uint8Array<ArrayBuffer> }
  | { kind: "missing" }
  | { kind: "unavailable" };

/** A cover at one of its sources: `key` is lib/cover-url.ts coverKey's name for it. */
export type CoverRef = { key: string; size: CoverSize } & (
  | { source: "openlibrary"; id: number }
  | { source: "google"; id: string }
  | { source: "calibre"; id: number }
);

export type CoverFile = ({ kind: "cover" } & CoverRef) | { kind: "upload"; version: number };

/**
 * What a cover file name asks for: "8236472-M.jpg" is an Open Library cover at
 * a size, "g-jdbf0QEACAAJ-M.jpg" a Google Books volume's, "upload-3.jpg" a
 * book's third uploaded cover. Null for anything else.
 */
export function parseCoverFile(file: string): CoverFile | null {
  const cover = COVER_FILE.exec(file);
  if (cover) {
    const [, key, size] = cover as unknown as [string, string, CoverSize];
    if (key.startsWith("g-")) {
      return { kind: "cover", key, size, source: "google", id: key.slice(2) };
    }
    if (key.startsWith("c-")) {
      const id = Number(key.slice(2));
      if (id > MAX_COVER_ID) return null;
      return { kind: "cover", key, size, source: "calibre", id };
    }
    const id = Number(key);
    if (id > MAX_COVER_ID) return null;
    return { kind: "cover", key, size, source: "openlibrary", id };
  }
  const upload = UPLOAD_FILE.exec(file);
  if (upload) {
    const version = Number(upload[1]);
    if (version > MAX_COVER_ID) return null;
    return { kind: "upload", version };
  }
  return null;
}

/** The Calibre content server, as Flask's calibre.py reads it; null when unset. */
function calibreBase(): string | null {
  const url = (process.env.CALIBRE_URL ?? "").trim().replace(/\/+$/, "");
  return /^https?:\/\//.test(url) ? url : null;
}

function upstreamUrl(cover: CoverRef): string | null {
  if (cover.source === "calibre") {
    const base = calibreBase();
    if (!base) return null;
    const library = (process.env.CALIBRE_LIBRARY ?? "").trim();
    const path = library ? `/${encodeURIComponent(library)}` : "";
    return `${base}/get/thumb/${cover.id}${path}?sz=${CALIBRE_BOX[cover.size]}`;
  }
  if (cover.source === "google") {
    return (
      `https://books.google.com/books/content?id=${cover.id}` +
      `&printsec=frontcover&img=1&zoom=1&fife=w${GOOGLE_WIDTH[cover.size]}`
    );
  }
  return `https://covers.openlibrary.org/b/id/${cover.id}-${cover.size}.jpg?default=false`;
}

const inFlight = new Map<string, Promise<CoverResult>>();

/** Forget fetches in flight; for tests. */
export function resetCoverFetches(): void {
  inFlight.clear();
}

/** A cover's image from its source, at its size. */
export function fetchCover(cover: CoverRef): Promise<CoverResult> {
  const name = `${cover.key}-${cover.size}`;
  let pending = inFlight.get(name);
  if (!pending) {
    pending = fetchOnce(cover).finally(() => inFlight.delete(name));
    inFlight.set(name, pending);
  }
  return pending;
}

async function fetchOnce(cover: CoverRef): Promise<CoverResult> {
  const url = upstreamUrl(cover);
  if (!url) return { kind: "missing" };
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return { kind: "unavailable" };
  }

  const type = res.headers.get("content-type") ?? "";
  // Google's stand-in for a volume with no cover is a small PNG.
  const placeholder = cover.source === "google" && res.ok && !type.startsWith("image/jpeg");
  if (res.status === 404 || placeholder) return { kind: "missing" };

  const declared = Number(res.headers.get("content-length") ?? "0");
  if (!res.ok || !type.startsWith("image/") || declared > MAX_IMAGE_BYTES) {
    return { kind: "unavailable" };
  }
  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = new Uint8Array(await res.arrayBuffer());
  } catch {
    return { kind: "unavailable" };
  }
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_IMAGE_BYTES) {
    return { kind: "unavailable" };
  }
  return { kind: "image", bytes };
}
