"use client";

import { useState } from "react";
import { bookCoverUrl, coverUrl, type CoverBook, type CoverSize } from "@/lib/cover-url";

/**
 * A stable 1-8 from a name, so a drawn cover, or a series' slipcase, keeps its
 * colour.
 */
export function paletteSlot(title: string): number {
  let hash = 0;
  for (const ch of title) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
  return (Math.abs(hash) % 8) + 1;
}

/** Title without a Goodreads series suffix, for the drawn cover's face. */
function coverTitle(title: string): { main: string; series: string | null } {
  const match = title.match(/^(.*?)\s*\(([^()]*\d[^()]*)\)\s*$/);
  return match ? { main: match[1], series: match[2] } : { main: title, series: null };
}

type Size = CoverSize;

const FRAME: Record<Size, string> = {
  S: "w-10 aspect-[2/3] rounded shrink-0",
  M: "w-full aspect-[2/3] rounded-md",
  L: "w-full aspect-[2/3] rounded-lg",
};

/**
 * A cover drawn from the title, for books Open Library has no cover for. The
 * chart palette is the theme's set of distinct colours, defined for every
 * theme and dark style.
 */
function DrawnCover({
  title,
  authors,
  size,
}: {
  title: string;
  authors: string | null;
  size: Size;
}) {
  const { main, series } = coverTitle(title);
  const large = size === "L";
  return (
    <div
      className={`${FRAME[size]} @container relative overflow-hidden flex flex-col`}
      style={{ background: `var(--chart-${paletteSlot(title)})`, color: "var(--chart-on)" }}
      aria-hidden="true"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-black/30" />
      {size !== "S" && (
        <div className="relative flex flex-col h-full p-[9%] text-center">
          <div className="h-px bg-current opacity-40 mb-[10%]" />
          <p
            className={`font-serif font-semibold leading-tight line-clamp-5 break-words ${
              large ? "text-2xl" : "text-[clamp(0.6rem,10.5cqw,1rem)]"
            }`}
          >
            {main}
          </p>
          {series && (
            <p
              className={`mt-1.5 uppercase tracking-wider opacity-75 line-clamp-2 ${
                large ? "text-xs" : "text-[clamp(0.5rem,6cqw,0.6rem)]"
              }`}
            >
              {series}
            </p>
          )}
          <div className="mt-auto">
            <div className="h-px bg-current opacity-40 mb-1.5" />
            {authors && (
              <p
                className={`uppercase tracking-[0.12em] opacity-85 line-clamp-2 ${
                  large ? "text-xs" : "text-[clamp(0.5rem,6.5cqw,0.62rem)]"
                }`}
              >
                {authors}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A book's cover: its uploaded image, or Open Library's or Google Books', when
 * there is one; a drawn cover when there isn't or it fails to load.
 *
 * Give a shelved book as `book`: its cover is stored with it in MySQL and
 * served by app/api/books/[id]/covers. Give only `cover`, the source's key
 * (lib/cover-url.ts coverKey), where there is no book yet (a search hit, the
 * add form): that is passed through from the source, not kept.
 *
 * While the image loads, a shimmer holds its place, and the image fades in
 * over it. A failed load is retried once, after a pause. The cover routes
 * answer 404 rather than a blank or a placeholder for a cover with no image;
 * that lands in onError too, and the size check catches a 1x1 blank if it
 * comes anyway.
 */
export function Cover({
  book,
  cover = null,
  title,
  authors = null,
  size,
}: {
  book?: CoverBook;
  cover?: string | null;
  title: string;
  authors?: string | null;
  size: Size;
}) {
  const url = (s: Size) =>
    book ? bookCoverUrl(book, s) : cover != null ? coverUrl(cover, s) : null;
  const src = url(size);
  if (src == null) {
    return <DrawnCover title={title} authors={authors} size={size} />;
  }
  // Keyed on the URL: a new cover (an upload, say) starts over from loading,
  // rather than inheriting the old one's failure and staying drawn.
  return (
    <CoverImage
      key={src}
      src={src}
      preview={size === "L" ? url("M") : null}
      title={title}
      authors={authors}
      size={size}
    />
  );
}

function CoverImage({
  src,
  preview,
  title,
  authors,
  size,
}: {
  src: string;
  preview: string | null;
  title: string;
  authors: string | null;
  size: Size;
}) {
  const [state, setState] = useState<"loading" | "loaded" | "failed">("loading");
  // One retry before giving up: a dropped connection shouldn't cost a book
  // its cover for the rest of the visit.
  const [attempt, setAttempt] = useState(0);

  if (state === "failed") {
    return <DrawnCover title={title} authors={authors} size={size} />;
  }

  function settle(img: HTMLImageElement) {
    setState(img.naturalWidth > 1 ? "loaded" : "failed");
  }

  return (
    <div className={`${FRAME[size]} relative overflow-hidden bg-surface-hover`}>
      {preview && (
        // The large cover opens from the shelf, where the medium image is
        // already cached: show it at once and sharpen into the large one, so
        // what grows out of the shelf is the cover, not a grey box.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={preview}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
          aria-hidden="true"
        />
      )}
      {state === "loading" && size !== "L" && (
        <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute inset-y-0 -left-full w-full bg-gradient-to-r from-transparent via-white/20 to-transparent motion-safe:animate-[cover-shimmer_1.4s_ease-in-out_infinite]" />
        </div>
      )}
      {/* A plain <img>: the cover routes already serve these at their final
          size, so next/image's optimizer would only resize them again. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={attempt}
        // The retry's query string only gets past the browser's cached
        // failure; the cover routes ignore it.
        src={`${src}${attempt ? "?retry=1" : ""}`}
        alt=""
        loading={size === "L" ? "eager" : "lazy"}
        decoding="async"
        referrerPolicy="no-referrer"
        // A cached image can finish before React attaches onLoad.
        ref={(img) => {
          if (img?.complete && state === "loading") {
            if (img.naturalWidth > 0) settle(img);
          }
        }}
        onLoad={(e) => settle(e.currentTarget)}
        onError={() => {
          if (attempt === 0) setTimeout(() => setAttempt(1), 1500);
          else setState("failed");
        }}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
          state === "loaded" ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}
