import { cookies } from "next/headers";
import { getCover, parseCoverFile } from "@/lib/cover-cache";

// Cover images, cached on disk by lib/cover-cache.ts, which says why this is
// the one route that does more than forward to Flask.
//
// The cookie check is the same gate proxy.ts puts on the shelf page: a cheap
// filter, not authentication, as Next.js cannot verify the token. The images
// are public anyway; what it keeps is anonymous callers off the cache, whose
// size is bounded regardless.

type RouteContext = { params: Promise<{ file: string }> };

// A cover id names one image forever.
const FOREVER = "private, max-age=31536000, immutable";
const A_DAY = "private, max-age=86400";

export async function GET(_req: Request, { params }: RouteContext) {
  const jar = await cookies();
  if (!jar.get("access_token")) {
    return Response.json({ error: "Not signed in" }, { status: 401 });
  }

  const cover = parseCoverFile((await params).file);
  if (!cover) {
    return Response.json({ error: "No such cover" }, { status: 404 });
  }

  const result = await getCover(cover.id, cover.size);
  switch (result.kind) {
    case "image":
      return new Response(result.bytes, {
        headers: {
          "Content-Type": "image/jpeg",
          "Cache-Control": FOREVER,
          "X-Cover-Cache": result.cached ? "hit" : "miss",
        },
      });
    case "missing":
      // The page draws its own cover on an error, as it did for Open
      // Library's own 404.
      return new Response(null, { status: 404, headers: { "Cache-Control": A_DAY } });
    case "unavailable":
      // Not cached anywhere, so the page's retry reaches Open Library again.
      return new Response(null, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
