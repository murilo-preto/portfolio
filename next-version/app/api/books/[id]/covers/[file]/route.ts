import { NextResponse } from "next/server";
import { FLASK_BASE_URL } from "@/lib/constants";
import { fetchFlaskRaw, withRefreshedToken } from "@/lib/flask-client";
import { fetchOpenLibraryCover, parseCoverFile } from "@/lib/open-library-cover";

// A shelved book's cover, stored with the book in MySQL (Flask's book_covers).
//
//   <coverId>-<S|M|L>.jpg  Open Library's cover. Served from Flask when stored;
//                          otherwise fetched from Open Library here (see
//                          lib/open-library-cover.ts for why here), handed to
//                          Flask to keep, and served.
//   upload-<n>.jpg         The user's own cover, version n. Flask only.
//
// Either URL names one image forever: a book whose cover changes gets a new
// cover id or upload version, so a new URL.

type RouteContext = { params: Promise<{ id: string; file: string }> };

const FOREVER = "private, max-age=31536000, immutable";
const A_DAY = "private, max-age=86400";
const BOOK_ID = /^[1-9]\d{0,9}$/;

function image(bytes: Uint8Array<ArrayBuffer>, source: string) {
  return new NextResponse(bytes, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": FOREVER,
      "X-Cover-Source": source,
    },
  });
}

function status(code: number, cacheControl = "no-store") {
  return new NextResponse(null, { status: code, headers: { "Cache-Control": cacheControl } });
}

/** Flask's answer; "no-token" with no session to send; null if Flask is unreachable. */
async function askFlask(url: string, init?: RequestInit): Promise<Response | null | "no-token"> {
  try {
    return (await fetchFlaskRaw(url, init)) ?? "no-token";
  } catch (err) {
    console.error("Failed to reach Flask:", err);
    return null;
  }
}

export async function GET(_req: Request, { params }: RouteContext) {
  const { id, file } = await params;
  const cover = parseCoverFile(file);
  if (!BOOK_ID.test(id) || !cover) {
    return NextResponse.json({ error: "No such cover" }, { status: 404 });
  }
  const book = `${FLASK_BASE_URL}/books/${id}/cover`;
  const path = cover.kind === "upload" ? `${book}/upload` : `${book}/${cover.size}`;

  const stored = await askFlask(path);
  if (stored === "no-token") {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  if (stored?.status === 401) {
    return withRefreshedToken(stored, NextResponse.json({ error: "Not signed in" }, { status: 401 }));
  }
  if (stored?.ok) {
    const bytes = new Uint8Array(await stored.arrayBuffer());
    return withRefreshedToken(stored, image(bytes, "stored"));
  }

  if (cover.kind === "upload") {
    // Nothing to fall back on; the page draws a cover. Not cached, as the
    // upload may simply be mid-way.
    return stored ? withRefreshedToken(stored, status(404)) : status(502);
  }

  const result = await fetchOpenLibraryCover(cover.id, cover.size);
  if (result.kind === "missing") return status(404, A_DAY);
  if (result.kind === "unavailable") return status(502);

  // Keep it. Flask refuses it if the book is not the caller's or no longer
  // has this cover; either way the image itself is public and still served.
  const kept = await askFlask(`${book}/${cover.size}?cover_id=${cover.id}`, {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: result.bytes,
  });
  if (kept instanceof Response && !kept.ok) {
    console.warn(`Cover ${cover.id}-${cover.size} of book ${id} not stored: ${kept.status}`);
  }
  const response = image(result.bytes, "openlibrary");
  return kept instanceof Response ? withRefreshedToken(kept, response) : response;
}
