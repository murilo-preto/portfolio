"use client";

import { useState } from "react";
import type { Book } from "@/lib/types";
import { bookCoverUrl } from "@/lib/cover-url";
import { paletteSlot } from "./Cover";
import { seriesProgress } from "./series";

/** Books whose tops show above the case; a longer series stops there. */
const SHOWN = 8;

/** Past this many books the progress bar's segments run together, as
 *  gaps between them would leave slivers too thin to read. */
const GAPPED = 24;

/** Each book's height above the case, as a share of the gap, so the row of
 *  tops is uneven like real books rather than a ruled line. */
const RISE = [92, 100, 84, 96, 88, 100, 90, 82];

/**
 * A series on the shelf, as a slipcase two grid columns wide: a low black
 * case with the series' name printed on the front, and the books standing in
 * it, most of their covers showing above it. Hovering draws the books up a little, one after
 * another; clicking opens the series' panel.
 *
 * The case is black in every theme and dark style, with a faint light edge so
 * it still separates from a dark page.
 *
 * Along the foot of the case, a bar with a segment per book of the whole
 * series, from every shelf: filled for read, half for reading, hatched for on
 * hold, empty for want to read.
 *
 * The box is as tall as a single cover in the next column. An invisible
 * spacer, one column wide and shaped like a cover, sets that height, so the
 * tile lines up with its neighbours whatever the grid's width.
 */
export function SeriesStack({
  name,
  books,
  series,
  index,
  onOpen,
}: {
  name: string;
  /** This shelf's books of the series, which stand in the case. */
  books: Book[];
  /** Every book of the series, on any shelf, in series order. */
  series: Book[];
  index: number;
  onOpen: () => void;
}) {
  const shown = books.slice(0, SHOWN);
  const authors = [...new Set(books.map((b) => b.authors).filter(Boolean))].join(", ");
  const progress = seriesProgress(series);
  const summary =
    progress.read === progress.total
      ? `All ${progress.total} read`
      : `${progress.read} of ${progress.total} read` +
        (progress.reading ? ` · ${progress.reading} reading` : "");

  return (
    <li
      className="group relative col-span-3 sm:col-span-2 animate-rise"
      style={{ animationDelay: `${Math.min(index * 18, 360)}ms` }}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${name}, a series of ${books.length} books here; ${summary}`}
        className="block w-full text-left outline-none"
      >
        <span className="grid grid-cols-3 sm:grid-cols-2 gap-x-4">
          <span className="col-start-1 row-start-1 aspect-[2/3]" aria-hidden="true" />
          <span
            className={
              "col-span-full col-start-1 row-start-1 relative block rounded-lg [container-type:size] " +
              "group-has-[:focus-visible]:ring-2 group-has-[:focus-visible]:ring-offset-2 " +
              "group-has-[:focus-visible]:ring-[var(--color-strong)]"
            }
            aria-hidden="true"
          >
            {/* The tops of the books, standing in the case. They reach down
                behind its front, so lifting them never shows a gap. */}
            <span className="absolute inset-x-[9%] top-[4%] bottom-[30%] flex items-end gap-[2px]">
              {shown.map((book, i) => (
                <BookTop key={book.id} book={book} rise={RISE[i % RISE.length]} delay={i * 40} />
              ))}
            </span>

            {/* The case's front: a printed panel with an inset rule. */}
            <span
              className={
                "absolute inset-x-[4%] bottom-0 h-[40%] rounded-t-md rounded-b-sm p-[3cqh] " +
                "bg-[#111] text-white border border-white/12 " +
                "shadow-[0_-6px_14px_rgb(0_0_0/0.35),inset_0_1px_0_rgb(255_255_255/0.14),inset_-6px_0_0_rgb(0_0_0/0.35)]"
              }
            >
              <span className="flex h-full flex-col rounded-[3px] border border-white/25 px-[6%] pt-[2cqh] pb-[3cqh] text-center">
                <span className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[1.5cqh]">
                  <span className="font-serif font-semibold leading-[1.05] tracking-tight line-clamp-2 break-words text-[clamp(0.75rem,9cqh,1.35rem)]">
                    {name}
                  </span>
                  <span className="text-white/70 uppercase tracking-[0.12em] truncate max-w-full text-[clamp(0.55rem,4.5cqh,0.68rem)]">
                    {books.length} books
                  </span>
                </span>
                {/* Progress through the whole series, along the foot of the case. */}
                <span
                  className={`flex h-[max(4px,1.8cqh)] shrink-0 overflow-hidden rounded-full ${
                    series.length <= GAPPED ? "gap-[2px]" : ""
                  }`}
                >
                  {series.map((book) => (
                    <span
                      key={book.id}
                      className={`flex-1 ${series.length <= GAPPED ? "rounded-[2px]" : ""}`}
                      style={{ background: SEGMENT[book.status] }}
                    />
                  ))}
                </span>
              </span>
            </span>
          </span>
        </span>

        <span className="block mt-2.5 px-0.5">
          <span className="block text-sm font-medium leading-snug line-clamp-2">{name}</span>
          <span className="block text-xs text-muted truncate mt-0.5">
            {summary}
            {authors && ` · ${authors}`}
          </span>
        </span>
      </button>
    </li>
  );
}

/** A progress segment's fill on the black case: white, half of it for a book in progress. */
const SEGMENT: Record<Book["status"], string> = {
  read: "rgb(255 255 255 / 0.9)",
  reading: "linear-gradient(90deg, rgb(255 255 255 / 0.9) 50%, rgb(255 255 255 / 0.18) 50%)",
  want: "rgb(255 255 255 / 0.18)",
  // Hatched: started, then put down.
  on_hold:
    "repeating-linear-gradient(135deg, rgb(255 255 255 / 0.6) 0 2px, rgb(255 255 255 / 0.18) 2px 4px)",
};

/**
 * One book's top above the case: the upper part of its cover, or the drawn
 * cover's colour when there is no image or it fails to load.
 */
function BookTop({ book, rise, delay }: { book: Book; rise: number; delay: number }) {
  const src = bookCoverUrl(book, "M");
  // Which URL failed, not whether: a new upload gets its chance.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  return (
    <span
      className={
        "relative block min-w-0 flex-1 overflow-hidden rounded-t-[3px] " +
        "shadow-[inset_-2px_0_0_rgb(0_0_0/0.2),inset_0_1px_0_rgb(255_255_255/0.25)] " +
        "transition-transform duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] " +
        "motion-safe:group-hover:-translate-y-[7%] " +
        "motion-safe:group-has-[:focus-visible]:-translate-y-[7%]"
      }
      style={{
        height: `${rise}%`,
        background: `var(--chart-${paletteSlot(book.title)})`,
        transitionDelay: `${delay}ms`,
      }}
    >
      {src != null && src !== failedSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className="absolute inset-0 h-full w-full object-cover object-top"
        />
      )}
    </span>
  );
}
