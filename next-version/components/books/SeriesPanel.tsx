"use client";

import type { Book, BookStatus } from "@/lib/types";
import { BookCard } from "./BookCard";
import { formatDate } from "./model";
import { seriesOf } from "./series";

/** Each shelf's colour on the rail and in the progress bar: status tokens, so every theme has them. */
const TONE: Record<BookStatus, { dot: string; bar: string; label: string }> = {
  read: { dot: "bg-success-solid text-success-on", bar: "bg-success-solid", label: "read" },
  reading: { dot: "bg-info-solid text-info-on", bar: "bg-info-solid", label: "reading" },
  want: {
    dot: "border border-strong bg-surface text-muted",
    bar: "bg-surface-hover",
    label: "want to read",
  },
};

const ORDER: BookStatus[] = ["read", "reading", "want"];

function statusLine(book: Book): string {
  if (book.status === "read") {
    return book.finished_on ? `Finished ${formatDate(book.finished_on)}` : "Read";
  }
  return book.status === "reading" ? "Reading now" : "Want to read";
}

/**
 * A whole series, from every shelf: how far through it you are, then the
 * books in order along a numbered rail. The rail's dots carry each book's
 * shelf; books not yet started sit back until hovered. A long series scrolls
 * sideways.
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

      {/* Scroll padding matches the side padding, or the first snap point
          would pull the first book flush against the panel's edge. The
          edges fade, hinting that a long series scrolls on. */}
      <ol
        className={
          "flex overflow-x-auto snap-x snap-mandatory pb-3 -mx-5 px-5 scroll-px-5 " +
          "sm:-mx-7 sm:px-7 sm:scroll-px-7 [scrollbar-width:thin] " +
          "[mask-image:linear-gradient(to_right,transparent,black_1.25rem,black_calc(100%-1.25rem),transparent)]"
        }
      >
        {books.map((book, index) => {
          const number = seriesOf(book.title)?.number;
          const last = index === books.length - 1;
          return (
            <li
              key={book.id}
              className={`w-28 sm:w-36 shrink-0 snap-start ${last ? "" : "pr-4 sm:pr-5"}`}
            >
              <div className="flex items-center mb-3" aria-hidden="true">
                <span
                  className={`grid place-items-center w-7 h-7 shrink-0 rounded-full text-xs font-semibold tabular-nums ${TONE[book.status].dot}`}
                >
                  {number ?? "·"}
                </span>
                {!last && <span className="flex-1 h-px bg-[var(--color-strong)] opacity-40 -mr-4 sm:-mr-5" />}
              </div>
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
                className={`text-[0.7rem] mt-0.5 px-0.5 ${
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
