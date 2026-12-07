"use client";

import { createContext, useContext } from "react";
import { motion } from "framer-motion";
import type { Book } from "@/lib/types";
import { Cover } from "./Cover";
import { formatMonth } from "./model";
import { seriesOf } from "./series";
import { CalibreBadge } from "./ui";

/** The shared-layout id that lets a cover grow from the shelf into its panel. */
export const coverLayoutId = (bookId: number) => `book-cover-${bookId}`;

/** The book whose panel is open, if any: its shelf copies stay hidden meanwhile. */
export const OpenBookContext = createContext<number | null>(null);

/**
 * A cover on the shelf, the shared-layout partner of the one in the book's
 * panel. While that panel is open this copy is held at opacity 0 by a plain
 * wrapper, out of framer-motion's reach. framer hides it too, but whenever the
 * panel's layout changes (editing, the shelf switch, the month picker) it
 * re-measures the pair and lets this copy show at its shelf position for a
 * few frames: a flicker. Once the panel closes the wrapper lets go and the
 * cover flies home as before.
 */
export function ShelfCover({ book, smallBadge = false }: { book: Book; smallBadge?: boolean }) {
  const opened = useContext(OpenBookContext) === book.id;
  return (
    <div className={`w-full h-full ${opened ? "opacity-0" : ""}`}>
      <motion.div layoutId={coverLayoutId(book.id)} className="relative w-full h-full">
        <Cover book={book} title={book.title} authors={book.authors} size="M" />
        {/* Inside the moving cover, so it leaves with it when the panel opens. */}
        {book.calibre_id != null && <CalibreBadge small={smallBadge} />}
      </motion.div>
    </div>
  );
}

/** The detail layer's entrance. */
const REVEAL =
  "opacity-0 translate-y-2 transition-[opacity,transform] duration-300 ease-out " +
  "group-hover:opacity-100 group-hover:translate-y-0 " +
  "group-has-[:focus-visible]:opacity-100 group-has-[:focus-visible]:translate-y-0";

/** The cover's lift on hover or keyboard focus. Written out in full: Tailwind only generates classes it can read. */
export const COVER_LIFT =
  "shadow-[0_2px_6px_rgb(0_0_0/0.18)] " +
  "transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] " +
  "group-hover:shadow-[0_18px_30px_-8px_rgb(0_0_0/0.45)] " +
  "group-has-[:focus-visible]:shadow-[0_18px_30px_-8px_rgb(0_0_0/0.45)] " +
  "group-has-[:focus-visible]:ring-2 group-has-[:focus-visible]:ring-offset-2 " +
  "group-has-[:focus-visible]:ring-[var(--color-strong)] " +
  "motion-safe:group-hover:[transform:translateY(-6px)_rotateY(-9deg)] " +
  "motion-safe:group-has-[:focus-visible]:[transform:translateY(-6px)_rotateY(-9deg)]";

export function bookDates(book: Book): string | null {
  if (book.status === "read" && book.finished_on) {
    return `Finished ${formatMonth(book.finished_on)}`;
  }
  if (book.status === "reading" && book.started_on) {
    return `Reading since ${formatMonth(book.started_on)}`;
  }
  if (book.status === "on_hold" && book.started_on) {
    return `Started ${formatMonth(book.started_on)}`;
  }
  return null;
}

/** The caption's title: inside a series, "Blackflame" rather than "Blackflame (Cradle, #3)". */
function captionTitle(book: Book, inSeries: boolean): string {
  return (inSeries && seriesOf(book.title)?.bookTitle) || book.title;
}

/** Enter and Space open a role="button" element, as they would a <button>. */
export function activateOnKey(open: () => void) {
  return (e: React.KeyboardEvent) => {
    if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
      e.preventDefault();
      open();
    }
  };
}

/**
 * One book on the shelf: its cover, with the title and author underneath.
 * Hovering lifts and tilts the cover from the spine, sweeps a sheen across,
 * and brings up the rest (year, pages, dates). The actions (shelf, edit,
 * remove) live in the book's own panel, which a click or a tap opens.
 *
 * The clickable element is a div with role="button", not a <button>: the
 * framer-motion cover inside it renders a div, which a button can't hold.
 */
export function BookCard({
  book,
  index,
  onOpen,
  inSeries = false,
  as: Tag = "li",
}: {
  book: Book;
  index: number;
  onOpen: () => void;
  /** Shown in its series' panel, where the series name and the author would only repeat. */
  inSeries?: boolean;
  /** "div" when the caller supplies the list item around it. */
  as?: "li" | "div";
}) {
  const dates = bookDates(book);
  const meta = [book.published_year, book.pages && `${book.pages} pages`]
    .filter(Boolean)
    .join(" · ");

  return (
    <Tag
      className="group relative animate-rise [perspective:900px]"
      style={{ animationDelay: `${Math.min(index * 18, 360)}ms` }}
    >
      <div
        onClick={onOpen}
        onKeyDown={activateOnKey(onOpen)}
        role="button"
        tabIndex={0}
        aria-label={`${book.title}${book.authors ? `, by ${book.authors}` : ""}`}
        className="block cursor-pointer outline-none"
      >
        <div className={`relative aspect-[2/3] rounded-md overflow-hidden origin-left ${COVER_LIFT}`}>
          <ShelfCover book={book} />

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

          {/* The rest of the details, over a scrim so they read on any cover. */}
          {(meta || dates) && (
            <div
              className={
                "absolute inset-x-0 bottom-0 px-2.5 pb-2.5 pt-10 sm:px-3 sm:pb-3 text-white " +
                "bg-gradient-to-t from-black/90 via-black/60 to-transparent " +
                "opacity-0 transition-opacity duration-300 " +
                "group-hover:opacity-100 group-has-[:focus-visible]:opacity-100"
              }
            >
              <p className={`${REVEAL} text-[0.7rem] text-white/85 leading-snug`}>
                {meta}
                {meta && dates && <br />}
                {dates}
              </p>
            </div>
          )}
        </div>

        <div className="mt-2.5 px-0.5">
          <p className="text-sm font-medium leading-snug line-clamp-2">
            {captionTitle(book, inSeries)}
          </p>
          {book.authors && !inSeries && (
            <p className="text-xs text-muted truncate mt-0.5">{book.authors}</p>
          )}
        </div>
      </div>
    </Tag>
  );
}
