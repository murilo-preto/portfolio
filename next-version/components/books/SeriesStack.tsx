"use client";

import { Layers } from "lucide-react";
import type { Book } from "@/lib/types";
import { Cover } from "./Cover";

/**
 * A series on the shelf, as one stack: the first book on top, the next two
 * peeking out behind. Hovering fans the stack open like a hand of cards;
 * clicking opens the series' own panel with every book in it.
 *
 * Each transform is written out in full because Tailwind only generates
 * classes it can read in the source.
 */
export function SeriesStack({
  name,
  books,
  index,
  onOpen,
}: {
  name: string;
  books: Book[];
  index: number;
  onOpen: () => void;
}) {
  const [top, second, third] = books;
  const authors = [...new Set(books.map((b) => b.authors).filter(Boolean))].join(", ");

  return (
    <li
      className="group relative animate-rise"
      style={{ animationDelay: `${Math.min(index * 18, 360)}ms` }}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${name}, a series of ${books.length} books`}
        className="relative block w-full aspect-[2/3] text-left outline-none rounded-md focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[var(--color-strong)]"
      >
        {third && (
          <div
            className={
              "absolute inset-0 origin-bottom rounded-md overflow-hidden brightness-75 " +
              "shadow-[0_2px_6px_rgb(0_0_0/0.25)] " +
              "[transform:translate(10px,-10px)_rotate(4deg)] " +
              "transition-transform duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] " +
              "motion-safe:group-hover:[transform:translate(34%,-4px)_rotate(14deg)] " +
              "motion-safe:group-has-[:focus-visible]:[transform:translate(34%,-4px)_rotate(14deg)]"
            }
            aria-hidden="true"
          >
            <Cover coverId={third.cover_id} title={third.title} authors={third.authors} size="M" />
          </div>
        )}
        {second && (
          <div
            className={
              "absolute inset-0 origin-bottom rounded-md overflow-hidden brightness-90 " +
              "shadow-[0_2px_6px_rgb(0_0_0/0.25)] " +
              "[transform:translate(5px,-5px)_rotate(2deg)] " +
              "transition-transform duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] " +
              "motion-safe:group-hover:[transform:translate(17%,-2px)_rotate(7deg)] " +
              "motion-safe:group-has-[:focus-visible]:[transform:translate(17%,-2px)_rotate(7deg)]"
            }
            aria-hidden="true"
          >
            <Cover
              coverId={second.cover_id}
              title={second.title}
              authors={second.authors}
              size="M"
            />
          </div>
        )}
        <div
          className={
            "absolute inset-0 origin-bottom rounded-md overflow-hidden " +
            "shadow-[0_2px_8px_rgb(0_0_0/0.3)] " +
            "transition-[transform,box-shadow] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] " +
            "group-hover:shadow-[0_18px_30px_-8px_rgb(0_0_0/0.45)] " +
            "motion-safe:group-hover:[transform:translate(-6%,-6px)_rotate(-3deg)] " +
            "motion-safe:group-has-[:focus-visible]:[transform:translate(-6%,-6px)_rotate(-3deg)]"
          }
        >
          <Cover coverId={top.cover_id} title={top.title} authors={top.authors} size="M" />
          <div className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/30 via-white/10 to-transparent" />

          {/* The series' name, over a scrim, once the stack fans open. */}
          <div
            className={
              "absolute inset-0 flex flex-col justify-end p-2.5 sm:p-3 text-white " +
              "bg-gradient-to-t from-black/95 via-black/65 to-transparent " +
              "opacity-0 transition-opacity duration-300 " +
              "group-hover:opacity-100 group-has-[:focus-visible]:opacity-100"
            }
          >
            <p className="font-semibold text-sm leading-snug line-clamp-3">{name}</p>
            {authors && <p className="text-xs text-white/80 mt-0.5 line-clamp-2">{authors}</p>}
            <p className="text-[0.7rem] text-white/65 mt-1.5">Open the series ›</p>
          </div>
        </div>

        {/* How many books the stack holds. */}
        <span className="absolute -top-2 -right-2 z-10 flex items-center gap-1 rounded-full bg-invert text-invert-fg px-2 py-0.5 text-[0.7rem] font-semibold tabular-nums shadow-md">
          <Layers size={11} aria-hidden="true" />
          {books.length}
        </span>
      </button>
    </li>
  );
}
