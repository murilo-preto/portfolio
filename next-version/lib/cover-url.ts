/**
 * Where the browser loads a cover from: the app's own routes, never
 * covers.openlibrary.org, books.google.com or the Calibre server directly.
 * Safe for client components.
 */
import type { Book } from "@/lib/types";

export type CoverSize = "S" | "M" | "L";

/** The fields of a shelved book that decide its cover. */
export type CoverBook = Pick<
  Book,
  "id" | "cover_id" | "google_cover_id" | "calibre_id" | "cover_upload"
>;

/**
 * The name of a book's cover at its source: "c-" and its id in the user's
 * Calibre library, which wins; else its Open Library cover id; else "g-" and
 * its Google Books volume id; null when it has none. Flask names stored images
 * the same way (routes/books.py _cover_key).
 */
export function coverKey(book: {
  cover_id: number | null;
  google_cover_id: string | null;
  calibre_id: number | null;
}): string | null {
  if (book.calibre_id != null) return `c-${book.calibre_id}`;
  if (book.cover_id != null) return String(book.cover_id);
  if (book.google_cover_id) return `g-${book.google_cover_id}`;
  return null;
}

/**
 * A cover by its key, passed through from its source and not kept: for search
 * hits and the add form, where there is no book yet
 * (app/api/books/covers/[file]).
 */
export function coverUrl(key: string, size: CoverSize): string {
  return `/api/books/covers/${key}-${size}.jpg`;
}

/**
 * A shelved book's cover, stored with the book (app/api/books/[id]/covers):
 * its own upload when it has one, shown at every size; else its source's;
 * else null, for the page to draw one.
 */
export function bookCoverUrl(book: CoverBook, size: CoverSize): string | null {
  if (book.cover_upload != null) {
    return `/api/books/${book.id}/covers/upload-${book.cover_upload}.jpg`;
  }
  const key = coverKey(book);
  return key == null ? null : `/api/books/${book.id}/covers/${key}-${size}.jpg`;
}
