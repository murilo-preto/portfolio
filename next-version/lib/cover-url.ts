/**
 * Where the browser loads a cover from: the app's own routes, never
 * covers.openlibrary.org directly. Safe for client components.
 */
import type { Book } from "@/lib/types";

export type CoverSize = "S" | "M" | "L";

/** The fields of a shelved book that decide its cover. */
export type CoverBook = Pick<Book, "id" | "cover_id" | "cover_upload">;

/**
 * An Open Library cover by id, passed through and not kept: for search hits
 * and the add form, where there is no book yet (app/api/books/covers/[file]).
 */
export function coverUrl(coverId: number, size: CoverSize): string {
  return `/api/books/covers/${coverId}-${size}.jpg`;
}

/**
 * A shelved book's cover, stored with the book (app/api/books/[id]/covers):
 * its own upload when it has one, shown at every size; else Open Library's;
 * else null, for the page to draw one.
 */
export function bookCoverUrl(book: CoverBook, size: CoverSize): string | null {
  if (book.cover_upload != null) {
    return `/api/books/${book.id}/covers/upload-${book.cover_upload}.jpg`;
  }
  if (book.cover_id != null) {
    return `/api/books/${book.id}/covers/${book.cover_id}-${size}.jpg`;
  }
  return null;
}
