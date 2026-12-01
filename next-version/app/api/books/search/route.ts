import { proxyFlaskJson } from "@/lib/category-proxy";

// Open Library lookup, made by Flask so the browser never calls it for search.
// Only `q` is relayed; Flask checks its length.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return proxyFlaskJson(`/books/search?q=${encodeURIComponent(q)}`, "GET");
}
