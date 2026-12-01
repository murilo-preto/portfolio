/**
 * Where the browser loads a cover from: the app's own cache
 * (app/api/books/covers/[file]), never covers.openlibrary.org or
 * books.google.com directly. Safe for client components; the cache itself is
 * server-only.
 */

/**
 * The cache's name for a book's cover: its Open Library cover id, else
 * "g-" and its Google Books volume id; null when it has neither.
 */
export function coverKey(book: {
  cover_id: number | null;
  google_cover_id: string | null;
}): string | null {
  if (book.cover_id != null) return String(book.cover_id);
  if (book.google_cover_id) return `g-${book.google_cover_id}`;
  return null;
}

export function coverUrl(key: string, size: "S" | "M" | "L"): string {
  return `/api/books/covers/${key}-${size}.jpg`;
}
