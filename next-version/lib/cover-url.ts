/**
 * Where the browser loads a cover from: the app's own cache
 * (app/api/books/covers/[file]), never covers.openlibrary.org directly.
 * Safe for client components; the cache itself is server-only.
 */
export function coverUrl(coverId: number, size: "S" | "M" | "L"): string {
  return `/api/books/covers/${coverId}-${size}.jpg`;
}
