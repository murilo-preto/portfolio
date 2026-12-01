/**
 * A disk cache for cover images, served by
 * GET /api/books/covers/<id>-<S|M|L>.jpg for an Open Library cover id, and
 * GET /api/books/covers/g-<volume id>-<S|M|L>.jpg for a Google Books volume.
 *
 * A cover id names one image forever, so a cached cover never goes stale: it is
 * fetched from covers.openlibrary.org (or books.google.com) once, kept on disk,
 * and from then on the browser gets it from here. The upstream URL is built
 * here from the id alone, so a request can only ever reach those two hosts. That is faster than Open Library (whose covers
 * often redirect through archive.org), keeps the shelf's covers up while it is
 * down, and means the browser no longer contacts Open Library at all.
 *
 * This lives in Next.js rather than Flask on purpose. A first visit to a big
 * shelf asks for dozens of covers at once; Node waits on them without blocking
 * anything, where gunicorn's eight request slots would be taken up by image
 * fetches and stall every API call behind them.
 *
 * - Open Library answers 404 for an id with no image (because of
 *   `default=false`); Google answers 200 with an "image not available" PNG,
 *   where its covers are JPEGs. Either is remembered for MISSING_TTL_MS so a
 *   shelf does not ask again on every render, and passed on as a 404 for the
 *   page to draw a cover of its own.
 * - Anything else that goes wrong (timeout, 5xx, not an image) is not cached,
 *   so the page's retry asks Open Library again.
 * - Concurrent requests for the same cover share one fetch.
 * - The directory is capped at COVER_CACHE_MAX_MB; past it, the least recently
 *   served files go first. Ids are only numbers, but anyone signed in could ask
 *   for many, so the cap is what bounds the disk.
 *
 * Server-only: it reads the filesystem.
 */
import { mkdir, readdir, readFile, rename, stat, unlink, utimes, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const COVER_SIZES = ["S", "M", "L"] as const;
export type CoverSize = (typeof COVER_SIZES)[number];

const MAX_COVER_ID = 4294967295;
const FILE_NAME = /^(?:([1-9]\d{0,9})|g-([A-Za-z0-9_-]{1,20}))-([SML])\.jpg$/;

export const UPSTREAM_TIMEOUT_MS = 10_000;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MISSING_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_MB = 200;
/** A prune brings the cache down to this share of the cap, not just under it. */
const PRUNE_TO = 0.8;
/** What a file costs on disk at least, so empty `.missing` markers count too. */
const BLOCK_BYTES = 4096;
const USER_AGENT = "Namu/1.0";

export type CoverResult =
  | { kind: "image"; bytes: Uint8Array<ArrayBuffer>; cached: boolean }
  | { kind: "missing" }
  | { kind: "unavailable" };

export type CoverRef =
  | { source: "openlibrary"; id: number; size: CoverSize }
  | { source: "google"; id: string; size: CoverSize };

/** Widths asked of Google for each size, near what Open Library serves. */
const GOOGLE_WIDTH: Record<CoverSize, number> = { S: 160, M: 400, L: 800 };

/** The cover a name like "8236472-M.jpg" or "g-jdbf0QEACAAJ-M.jpg" names, or null. */
export function parseCoverFile(file: string): CoverRef | null {
  const match = FILE_NAME.exec(file);
  if (!match) return null;
  const size = match[3] as CoverSize;
  if (match[2]) return { source: "google", id: match[2], size };
  const id = Number(match[1]);
  if (id > MAX_COVER_ID) return null;
  return { source: "openlibrary", id, size };
}

/** The file name without its extension, which is also the cache's key. */
function nameOf(cover: CoverRef): string {
  return cover.source === "google" ? `g-${cover.id}-${cover.size}` : `${cover.id}-${cover.size}`;
}

function upstreamUrl(cover: CoverRef): string {
  if (cover.source === "google") {
    return (
      `https://books.google.com/books/content?id=${cover.id}` +
      `&printsec=frontcover&img=1&zoom=1&fife=w${GOOGLE_WIDTH[cover.size]}`
    );
  }
  return `https://covers.openlibrary.org/b/id/${cover.id}-${cover.size}.jpg?default=false`;
}

export function coverCacheDir(): string {
  return process.env.COVER_CACHE_DIR || path.join(os.tmpdir(), "namu-cover-cache");
}

function maxBytes(): number {
  const mb = Number(process.env.COVER_CACHE_MAX_MB);
  return (Number.isFinite(mb) && mb > 0 ? mb : DEFAULT_MAX_MB) * 1024 * 1024;
}

const inFlight = new Map<string, Promise<CoverResult>>();
/** Bytes in the cache directory, counted once and then kept up to date. */
let knownBytes: { dir: string; bytes: number } | null = null;

/** Forget in-memory state; for tests that point the cache at a fresh directory. */
export function resetCoverCacheState(): void {
  inFlight.clear();
  knownBytes = null;
}

export async function getCover(cover: CoverRef): Promise<CoverResult> {
  const dir = coverCacheDir();
  const name = nameOf(cover);
  const image = path.join(dir, `${name}.jpg`);

  try {
    const bytes = new Uint8Array(await readFile(image));
    // The file's mtime is its last use, which is what pruning orders by.
    const now = new Date();
    utimes(image, now, now).catch(() => {});
    return { kind: "image", bytes, cached: true };
  } catch {
    // Not cached yet.
  }

  try {
    const marker = await stat(path.join(dir, `${name}.missing`));
    if (Date.now() - marker.mtimeMs < MISSING_TTL_MS) return { kind: "missing" };
  } catch {
    // Never found missing, or long enough ago to ask again.
  }

  const key = path.join(dir, name);
  let pending = inFlight.get(key);
  if (!pending) {
    pending = fetchAndStore(dir, cover).finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
  }
  return pending;
}

async function fetchAndStore(dir: string, cover: CoverRef): Promise<CoverResult> {
  const name = nameOf(cover);
  let res: Response;
  try {
    res = await fetch(upstreamUrl(cover), {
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
  if (res.status === 404 || placeholder) {
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(path.join(dir, `${name}.missing`), "");
      await account(dir, 0);
    } catch {
      // Unrecorded, so it is asked about again next time; no harm.
    }
    return { kind: "missing" };
  }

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

  try {
    await store(dir, path.join(dir, `${name}.jpg`), bytes);
  } catch {
    // A full or read-only disk costs the caching, not the cover.
  }
  return { kind: "image", bytes, cached: false };
}

async function store(dir: string, file: string, bytes: Uint8Array): Promise<void> {
  await mkdir(dir, { recursive: true });
  // Written aside and renamed in, so a reader never sees half a file.
  const temp = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  try {
    await writeFile(temp, bytes);
    await rename(temp, file);
  } catch (e) {
    await unlink(temp).catch(() => {});
    throw e;
  }
  await account(dir, bytes.byteLength);
}

/** Count a file just written, and prune if that took the cache past its cap. */
async function account(dir: string, size: number): Promise<void> {
  if (knownBytes?.dir !== dir) {
    knownBytes = { dir, bytes: await totalBytes(dir) };
  } else {
    knownBytes.bytes += Math.max(size, BLOCK_BYTES);
  }
  if (knownBytes.bytes > maxBytes()) {
    knownBytes.bytes = await prune(dir, maxBytes() * PRUNE_TO);
  }
}

async function entries(dir: string) {
  const names = await readdir(dir);
  const found: { file: string; size: number; used: number }[] = [];
  for (const name of names) {
    if (!name.endsWith(".jpg") && !name.endsWith(".missing")) continue;
    try {
      const s = await stat(path.join(dir, name));
      found.push({
        file: path.join(dir, name),
        size: Math.max(s.size, BLOCK_BYTES),
        used: s.mtimeMs,
      });
    } catch {
      // Removed meanwhile.
    }
  }
  return found;
}

async function totalBytes(dir: string): Promise<number> {
  return (await entries(dir)).reduce((sum, e) => sum + e.size, 0);
}

/** Delete the least recently used files until at most `target` bytes remain. */
async function prune(dir: string, target: number): Promise<number> {
  const all = (await entries(dir)).sort((a, b) => a.used - b.used);
  let total = all.reduce((sum, e) => sum + e.size, 0);
  for (const entry of all) {
    if (total <= target) break;
    try {
      await unlink(entry.file);
      total -= entry.size;
    } catch {
      // Already gone.
    }
  }
  return total;
}
