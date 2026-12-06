"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import type { Book } from "@/lib/types";
import { COVER_LIFT, activateOnKey, bookDates, coverLayoutId } from "./BookCard";
import { Cover } from "./Cover";
import { seriesOf } from "./series";
import { CalibreBadge, GHOST_BUTTON_CLASS } from "./ui";

/**
 * A book in progress, given more room than the shelf grid: the cover beside
 * its title, author and start date, with a button to mark it finished. The
 * cover and title open the book's panel, growing out through the same shared
 * layout id as a shelf card.
 */
export function ReadingCard({
  book,
  index,
  busy,
  onOpen,
  onFinish,
}: {
  book: Book;
  index: number;
  busy: boolean;
  onOpen: () => void;
  onFinish: () => void;
}) {
  const series = seriesOf(book.title);
  const meta = [bookDates(book), book.pages && `${book.pages} pages`].filter(Boolean).join(" · ");

  return (
    <li
      className="group/card animate-rise flex gap-4 rounded-xl border border-default bg-surface p-3 sm:p-4"
      style={{ animationDelay: `${Math.min(index * 40, 360)}ms` }}
    >
      <div className="group w-20 sm:w-24 shrink-0 [perspective:900px]">
        <div
          onClick={onOpen}
          onKeyDown={activateOnKey(onOpen)}
          role="button"
          tabIndex={0}
          aria-label={`${book.title}${book.authors ? `, by ${book.authors}` : ""}`}
          className={`relative aspect-[2/3] rounded-md overflow-hidden origin-left cursor-pointer outline-none ${COVER_LIFT}`}
        >
          <motion.div layoutId={coverLayoutId(book.id)} className="relative w-full h-full">
            <Cover book={book} title={book.title} authors={book.authors} size="M" />
            {book.calibre_id != null && <CalibreBadge small />}
          </motion.div>
          <div className="pointer-events-none absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-black/30 via-white/10 to-transparent" />
        </div>
      </div>

      <div className="min-w-0 flex flex-col">
        {series && (
          <p className="text-[0.7rem] uppercase tracking-wider text-muted truncate">
            {series.name}
            {series.number != null && ` · Book ${series.number}`}
          </p>
        )}
        <button
          type="button"
          onClick={onOpen}
          tabIndex={-1}
          className="text-left font-serif text-lg font-semibold leading-snug line-clamp-2 hover:underline decoration-dotted underline-offset-4"
        >
          {series?.bookTitle ?? book.title}
        </button>
        {book.authors && <p className="text-sm text-secondary truncate">{book.authors}</p>}
        {meta && <p className="text-xs text-muted mt-1">{meta}</p>}
        <div className="mt-auto pt-3">
          <button type="button" onClick={onFinish} disabled={busy} className={GHOST_BUTTON_CLASS}>
            <span className="inline-flex items-center gap-1.5">
              <Check size={12} aria-hidden="true" /> Mark finished
            </span>
          </button>
        </div>
      </div>
    </li>
  );
}
