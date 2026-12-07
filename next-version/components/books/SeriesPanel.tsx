"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Book, BookStatus } from "@/lib/types";
import { BookCard } from "./BookCard";
import { formatMonth } from "./model";
import { seriesOf } from "./series";

/** Each shelf's colour on the rail and in the progress bar: status tokens, so every theme has them. */
const TONE: Record<BookStatus, { dot: string; bar: string; label: string }> = {
  read: { dot: "bg-success-solid text-success-on", bar: "bg-success-solid", label: "read" },
  reading: { dot: "bg-info-solid text-info-on", bar: "bg-info-solid", label: "reading" },
  on_hold: { dot: "bg-warning-solid text-warning-on", bar: "bg-warning-solid", label: "on hold" },
  want: {
    dot: "border border-strong bg-surface text-muted",
    bar: "bg-surface-hover",
    label: "want to read",
  },
};

const ORDER: BookStatus[] = ["read", "reading", "on_hold", "want"];

function statusLine(book: Book): string {
  if (book.status === "read") {
    return book.finished_on ? `Read ${formatMonth(book.finished_on)}` : "Read";
  }
  if (book.status === "on_hold") return "On hold";
  return book.status === "reading" ? "Reading now" : "Want to read";
}

/** Grid spacing in px, matching gap-x-4 and gap-y-5 below. */
const GAP_X = 16;
const GAP_Y = 20;
/** A cover's width bounds: a short series shouldn't get giant covers, and a
 *  very long one stops shrinking here and scrolls instead. */
const MAX_COVER = 144;
const MIN_COVER = 56;
/** The smallest cover a single row may use; below it the books wrap into a grid. */
const ROW_MIN_COVER = 88;
/** Under each cover: its title (up to two lines) and its status line. */
const CAPTION = 66;

/**
 * The columns and cover width (px) for a series. One row, in reading order,
 * whenever every book fits across at a readable size and the row fits in
 * `height`. Otherwise a grid that shows every book without scrolling in
 * `height`, at the largest cover that allows. Rows are then evened out, so
 * seven books are four and three rather than six and one, keeping the cover
 * size the fit chose: widening the covers back to the fewer columns would
 * overflow the height again.
 */
export function fitColumns(
  count: number,
  width: number,
  height: number,
): { cols: number; cover: number } {
  const coverAt = (c: number) => Math.min(MAX_COVER, (width - GAP_X * (c - 1)) / c);
  const row = coverAt(count);
  if (row >= ROW_MIN_COVER && row * 1.5 + CAPTION <= height) return { cols: count, cover: row };
  let cols = count;
  for (let c = 1; c <= count; c++) {
    if (coverAt(c) < MIN_COVER) {
      cols = Math.max(1, c - 1);
      break;
    }
    const rows = Math.ceil(count / c);
    if (rows * (coverAt(c) * 1.5 + CAPTION) + (rows - 1) * GAP_Y <= height) {
      cols = c;
      break;
    }
  }
  return {
    cols: Math.max(1, Math.ceil(count / Math.ceil(count / cols))),
    cover: Math.max(MIN_COVER, coverAt(cols)),
  };
}

/**
 * Lays the books out to fit the panel: measures the list's width and the
 * height left under the header in the sheet (92vh, as Sheet caps it), and
 * refits on resize.
 */
function useFittedGrid(count: number) {
  const ref = useRef<HTMLOListElement>(null);
  const [layout, setLayout] = useState({ cols: Math.min(count, 6), cover: MAX_COVER });

  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    function fit() {
      if (!list) return;
      const width = list.clientWidth;
      const panel = list.closest<HTMLElement>("[role=dialog]");
      const top = panel ? list.getBoundingClientRect().top - panel.getBoundingClientRect().top : 0;
      const bottomPadding = parseFloat(getComputedStyle(list.parentElement ?? list).paddingBottom) || 0;
      const height = window.innerHeight * 0.92 - top - bottomPadding;
      const { cols, cover } = fitColumns(count, width, height);
      setLayout((l) => (l.cols === cols && l.cover === cover ? l : { cols, cover }));
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(list);
    window.addEventListener("resize", fit);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [count]);

  return { ref, ...layout };
}

/**
 * A whole series, from every shelf: how far through it you are, then all its
 * books in order on one screen: a single row when they fit across, a grid
 * when they don't, as large as fits. Each cover carries its
 * number in a badge coloured by its shelf; books not yet started sit back
 * until hovered.
 */
export function SeriesPanel({
  name,
  books,
  onOpenBook,
}: {
  name: string;
  books: Book[];
  onOpenBook: (id: number) => void;
}) {
  const counts = Object.fromEntries(
    ORDER.map((s) => [s, books.filter((b) => b.status === s).length]),
  ) as Record<BookStatus, number>;
  const authors = [...new Set(books.map((b) => b.authors).filter(Boolean))].join(", ");
  const { ref: gridRef, cols, cover } = useFittedGrid(books.length);

  return (
    <div className="p-5 sm:p-7 space-y-6">
      <div className="pr-8 space-y-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted">Series</p>
          <h2 className="text-2xl font-bold font-serif leading-tight">{name}</h2>
          <p className="text-sm text-secondary mt-0.5">
            {authors && `${authors} · `}
            {books.length} books
          </p>
        </div>

        <div className="space-y-1.5 max-w-md">
          <div
            className="flex h-2 rounded-full overflow-hidden bg-surface-hover"
            role="img"
            aria-label={`${counts.read} of ${books.length} read`}
          >
            {ORDER.map(
              (s) =>
                counts[s] > 0 && (
                  <span
                    key={s}
                    className={`${TONE[s].bar} h-full first:rounded-l-full last:rounded-r-full`}
                    style={{ width: `${(counts[s] / books.length) * 100}%` }}
                  />
                ),
            )}
          </div>
          <p className="flex flex-wrap gap-x-3 text-xs text-muted">
            {ORDER.map(
              (s) =>
                counts[s] > 0 && (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <span className={`inline-block w-2 h-2 rounded-full ${TONE[s].bar}`} aria-hidden="true" />
                    <span className="tabular-nums">{counts[s]}</span> {TONE[s].label}
                  </span>
                ),
            )}
          </p>
        </div>
      </div>

      <ol
        ref={gridRef}
        className="grid gap-x-4 gap-y-5"
        style={{ gridTemplateColumns: `repeat(${cols}, ${cover}px)` }}
      >
        {books.map((book, index) => {
          const number = seriesOf(book.title)?.number;
          return (
            <li key={book.id} className="relative min-w-0">
              {number != null && (
                <span
                  aria-hidden="true"
                  className={`absolute -left-2 -top-2 z-10 grid place-items-center w-6 h-6 rounded-full text-[0.7rem] font-semibold tabular-nums shadow-sm ring-2 ring-[var(--surface)] ${TONE[book.status].dot}`}
                >
                  {number}
                </span>
              )}
              <div
                className={
                  book.status === "want"
                    ? "opacity-55 saturate-50 hover:opacity-100 hover:saturate-100 transition-[opacity,filter] duration-300"
                    : ""
                }
              >
                <BookCard
                  as="div"
                  book={book}
                  index={index}
                  inSeries
                  onOpen={() => onOpenBook(book.id)}
                />
              </div>
              <p
                className={`text-[0.7rem] mt-0.5 px-0.5 truncate ${
                  book.status === "reading" ? "text-info font-medium" : "text-dim"
                }`}
              >
                {statusLine(book)}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
