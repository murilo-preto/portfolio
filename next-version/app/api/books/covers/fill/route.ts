import { proxyFlaskJson } from "@/lib/category-proxy";

// Looks up covers for the next few books without one. The page calls it until
// Flask reports nothing remaining.
export async function POST(req: Request) {
  return proxyFlaskJson("/books/covers/fill", "POST", req);
}
