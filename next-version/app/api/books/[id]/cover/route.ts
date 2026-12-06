import { NextResponse } from "next/server";
import { proxyFlaskJson } from "@/lib/category-proxy";
import { FLASK_BASE_URL } from "@/lib/constants";
import { fetchWithTokenRefresh } from "@/lib/flask-client";

// A book's uploaded cover. The page resizes the chosen image to a JPEG first
// (lib/resize-cover.ts); Flask checks what arrives. The image itself is read
// back through app/api/books/[id]/covers/[file].

type RouteContext = { params: Promise<{ id: string }> };

function flaskPath(id: string) {
  return `/books/${encodeURIComponent(id)}/cover/upload`;
}

/** Upload: the body is the image, raw, passed on as it came. */
export async function PUT(req: Request, { params }: RouteContext) {
  const { id } = await params;
  const body = await req.arrayBuffer();
  try {
    const { response } = await fetchWithTokenRefresh(`${FLASK_BASE_URL}${flaskPath(id)}`, {
      method: "PUT",
      headers: { "Content-Type": req.headers.get("content-type") ?? "application/octet-stream" },
      body,
    });
    return response;
  } catch (err) {
    console.error("Failed to reach Flask:", err);
    return NextResponse.json({ error: "Could not reach Flask service" }, { status: 502 });
  }
}

/** Remove the uploaded cover; the book goes back to Open Library's. */
export async function DELETE(req: Request, { params }: RouteContext) {
  const { id } = await params;
  return proxyFlaskJson(flaskPath(id), "DELETE", req);
}
