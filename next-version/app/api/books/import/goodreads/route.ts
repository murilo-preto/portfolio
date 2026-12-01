import { proxyFlaskJson } from "@/lib/category-proxy";

// Goodreads library import. The page sends the export's text as { csv };
// Flask parses and validates it (goodreads.py, routes/books.py).
export async function POST(req: Request) {
  return proxyFlaskJson("/books/import/goodreads", "POST", req);
}
