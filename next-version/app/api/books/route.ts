import { proxyFlaskJson } from "@/lib/category-proxy";

// The bookshelf. Validation lives in Flask (routes/books.py); this only
// attaches the caller's token and hands Flask's answer back.
export async function GET() {
  return proxyFlaskJson("/books", "GET");
}

export async function POST(req: Request) {
  return proxyFlaskJson("/books", "POST", req);
}
