"use client";

import { motion } from "framer-motion";
import type { Book } from "@/lib/types";
import { Cover } from "./Cover";
import { formatDate } from "./model";

/** The shared-layout id that lets a cover grow from the shelf into its panel. */
export const coverLayoutId = (bookId: number) => `book-cover-${bookId}`;

/** The detail layers' entrance, staggered top to bottom. */
const REVEAL =
  "opacity-0 translate-y-2 transition-[opacity,transform] duration-300 ease-out " +
  "group-hover:opacity-100 group-hover:translate-y-0 " +
  "group-has-[:focus-visible]:opacity-100 group-has-[:focus-visible]:translate-y-0";

export function bookDates(book: Book): string | null {
  if (book.status === "read" && book.finished_on) {
    return `Finished ${formatDate(book.finished_on)}`;
  }
  if (book.status === "reading" && book.started_on) {
    return `Reading since ${formatDate(book.started_on)}`;
  }
  return null;
}

/**
 * One book on the shelf: only its cover, until hovered. Hovering lifts and
 * tilts it from the spine, sweeps a sheen across, and brings up the details.
 * The actions (shelf, edit, remove) live in the book's own panel, which a
 * click, or a tap on a screen with no hover, opens.
 */
export function BookCard({
  book,
  index,
  onOpen,
}: {
  book: Book;
  index: number;
  onOpen: () => void;
}) {
  const dates = bookDates(book);
  const meta = [book.published_year, book.pages && `${book.pages} pages`]
    .filter(Boolean)
    .join(" · ");

  return (
    <li
      className="group relative animate-rise [perspective:900px]"
      style={{ animationDelay: `${Math.min(index * 18, 360)}ms` }}
    >
      <div
        onClick={onOpen}
        onKeyDown={(e) => {
          if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
            e.preventDefault();
            onOpen();
          }
        }}
        role="button"
        tabIndex={0}
        aria-label={`${book.title}${book.authors ? `, by ${book.authors}` : ""}`}
        className={
          "relative aspect-[2/3] rounded-md overflow-hidden cursor-pointer origin-left " +
          "shadow-[0_2px_6px_rgb(0_0_0/0.18)] outline-none " +
          "focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--color-strong)] " +
          "transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] " +
          // Written out in full: Tailwind only generates classes it can read.
          "group-hover:shadow-[0_18px_30px_-8px_rgb(0_0_0/0.45)] " +
          "group-has-[:focus-visible]:shadow-[0_18px_30px_-8px_rgb(0_0_0/0.45)] " +
          "motion-safe:group-hover:[transform:translateY(-6px)_rotateY(-9deg)] " +
          "motion-safe:group-has-[:focus-visible]:[transform:translateY(-6px)_rotateY(-9deg)]"
        }
      >
        <motion.div layoutId={coverLayoutId(book.id)} className="w-full h-full">
          <Cover coverId={book.cover_id} title={book.title} authors={book.authors} size="M" />
        </motion.div>

        {/* The spine: a soft fold along the left edge, as on a real cover. */}
        <div className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/30 via-white/10 to-transparent" />

        {/* A sheen that sweeps across as the book lifts. */}
        <div
          className={
            "pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 skew-x-[-20deg] " +
            "bg-gradient-to-r from-transparent via-white/30 to-transparent opacity-0 " +
            "motion-safe:transition-[transform,opacity] motion-safe:duration-700 ease-out " +
            "group-hover:opacity-100 group-hover:translate-x-[300%]"
          }
        />

        {/* The details, over a scrim so they read on any cover. */}
        <div
          className={
            "absolute inset-0 flex flex-col justify-end p-2.5 sm:p-3 text-white " +
            "bg-gradient-to-t from-black/95 via-black/70 to-black/10 " +
            "opacity-0 transition-opacity duration-300 " +
            "group-hover:opacity-100 group-has-[:focus-visible]:opacity-100"
          }
        >
          <p className={`${REVEAL} font-semibold text-sm leading-snug line-clamp-4`}>
            {book.title}
          </p>
          {book.authors && (
            <p className={`${REVEAL} delay-[40ms] text-xs text-white/80 mt-0.5 line-clamp-2`}>
              {book.authors}
            </p>
          )}
          {(meta || dates) && (
            <p className={`${REVEAL} delay-[80ms] text-[0.7rem] text-white/65 mt-1.5 leading-snug`}>
              {meta}
              {meta && dates && <br />}
              {dates}
            </p>
          )}
        </div>
      </div>
    </li>
  );
}
