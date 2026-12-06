/**
 * Fetching cover images from Open Library, for the cover routes.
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
 * - Open Library answers 404 for an id with no image (because of
 *   `default=false`); that is passed on as a 404 for the page to draw a cover
 *   of its own, which the browser keeps for a day.
 * - Anything else that goes wrong (timeout, 5xx, not an image) is
 *   "unavailable", so the page's retry asks Open Library again.
 * - Concurrent requests for the same cover share one fetch.
 *
 * Server-only.
 */

export const COVER_SIZES = ["S", "M", "L"] as const;
export type CoverSize = (typeof COVER_SIZES)[number];

const MAX_COVER_ID = 4294967295;
const COVER_FILE = /^([1-9]\d{0,9})-([SML])\.jpg$/;
const UPLOAD_FILE = /^upload-([1-9]\d{0,9})\.jpg$/;

export const UPSTREAM_TIMEOUT_MS = 10_000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const USER_AGENT = "Namu/1.0";

export type CoverResult =
  | { kind: "image"; bytes: Uint8Array<ArrayBuffer> }
  | { kind: "missing" }
  | { kind: "unavailable" };

export type CoverFile =
  | { kind: "openlibrary"; id: number; size: CoverSize }
  | { kind: "upload"; version: number };

/**
 * What a cover file name asks for: "8236472-M.jpg" is an Open Library cover at
 * a size, "upload-3.jpg" a book's third uploaded cover. Null for anything else.
 */
export function parseCoverFile(file: string): CoverFile | null {
  const cover = COVER_FILE.exec(file);
  if (cover) {
    const id = Number(cover[1]);
    if (id > MAX_COVER_ID) return null;
    return { kind: "openlibrary", id, size: cover[2] as CoverSize };
  }
  const upload = UPLOAD_FILE.exec(file);
  if (upload) {
    const version = Number(upload[1]);
    if (version > MAX_COVER_ID) return null;
    return { kind: "upload", version };
  }
  return null;
}

const inFlight = new Map<string, Promise<CoverResult>>();

/** Forget fetches in flight; for tests. */
export function resetCoverFetches(): void {
  inFlight.clear();
}

/** Open Library's image for a cover id at a size. */
export function fetchOpenLibraryCover(id: number, size: CoverSize): Promise<CoverResult> {
  const key = `${id}-${size}`;
  let pending = inFlight.get(key);
  if (!pending) {
    pending = fetchOnce(key).finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
  }
  return pending;
}

async function fetchOnce(name: string): Promise<CoverResult> {
  let res: Response;
  try {
    res = await fetch(`https://covers.openlibrary.org/b/id/${name}.jpg?default=false`, {
      headers: { "User-Agent": USER_AGENT },
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch {
    return { kind: "unavailable" };
  }

  if (res.status === 404) return { kind: "missing" };

  const type = res.headers.get("content-type") ?? "";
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
