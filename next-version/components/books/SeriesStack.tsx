"use client";

import type { Book } from "@/lib/types";
import { coverKey } from "@/lib/cover-url";
import { Cover } from "./Cover";

/** Covers shown in the box before the rest are counted as "+N". */
const SHOWN = 4;

/**
 * A series on the shelf, as a box set two grid columns wide: a recessed box
 * with the first few covers cascading along its ledge, first book in front,
 * and the series' name underneath. Hovering lifts the covers one after
 * another; clicking opens the series' panel.
 *
 * The box is as tall as a single cover in the next column. An invisible
 * spacer, one column wide and shaped like a cover, sets that height, so the
 * tile lines up with its neighbours whatever the grid's width.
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
  const shown = books.slice(0, SHOWN);
  const more = books.length - shown.length;
  const authors = [...new Set(books.map((b) => b.authors).filter(Boolean))].join(", ");

  return (
    <li
      className="group relative col-span-3 sm:col-span-2 animate-rise"
      style={{ animationDelay: `${Math.min(index * 18, 360)}ms` }}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${name}, a series of ${books.length} books`}
        className="block w-full text-left outline-none"
      >
        <span className="grid grid-cols-3 sm:grid-cols-2 gap-x-4">
          <span className="col-start-1 row-start-1 aspect-[2/3]" aria-hidden="true" />
          <span
            className={
              "col-span-full col-start-1 row-start-1 relative block overflow-hidden rounded-lg [container-type:size] " +
              "border border-default bg-surface-inset " +
              "shadow-[inset_0_2px_6px_rgb(0_0_0/0.08)] transition-colors duration-300 " +
              "group-hover:border-strong " +
              "group-has-[:focus-visible]:ring-2 group-has-[:focus-visible]:ring-offset-2 " +
              "group-has-[:focus-visible]:ring-[var(--color-strong)]"
            }
          >
            {/* The ledge the books stand on. */}
            <span
              className="absolute inset-x-0 bottom-0 h-[7%] border-t border-default bg-surface-hover"
              aria-hidden="true"
            />

            {/* About one cover's width per book, centred: a short set stands
                together with small gaps, and only a long one overlaps, once
                the cap is reached. */}
            {/* Sized in container units, not aspect-ratio: an aspect ratio
                would hand the width cap on to the height and shrink the
                covers. A cover is 84cqh tall, so 0.72 of that per book. */}
            <span
              className="absolute left-1/2 -translate-x-1/2 top-[9%] bottom-[7%]"
              style={{ width: `min(86cqw, ${(shown.length * 0.72 * 84).toFixed(1)}cqh)` }}
              aria-hidden="true"
            >
              {shown.map((book, i) => {
                // Spread from the left edge to the right one: left by a share
                // of the box, then back by the same share of the cover.
                const k = shown.length === 1 ? 0 : i / (shown.length - 1);
                return (
                  <span
                    key={book.id}
                    className="absolute bottom-0 h-full aspect-[2/3]"
                    style={{
                      left: `${k * 100}%`,
                      // Each book further back stands a little smaller and in
                      // shade, so the set reads as depth, not a crowded row.
                      transform: `translateX(-${k * 100}%) scale(${1 - i * 0.07})`,
                      transformOrigin: "bottom right",
                      filter: i ? `brightness(${1 - i * 0.1})` : undefined,
                      zIndex: shown.length - i,
                    }}
                  >
                    <span
                      className={
                        "relative block h-full overflow-hidden rounded-[5px] " +
                        "shadow-[4px_0_10px_-2px_rgb(0_0_0/0.35)] " +
                        "transition-transform duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)] " +
                        "motion-safe:group-hover:-translate-y-[6%] " +
                        "motion-safe:group-has-[:focus-visible]:-translate-y-[6%]"
                      }
                      style={{ transitionDelay: `${i * 45}ms` }}
                    >
                      <Cover
                        cover={coverKey(book)}
                        title={book.title}
                        authors={book.authors}
                        size="M"
                      />
                      <span className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/30 via-white/10 to-transparent" />
                    </span>
                  </span>
                );
              })}
            </span>

            {more > 0 && (
              <span className="absolute right-2 top-2 z-10 rounded-full bg-invert text-invert-fg px-2 py-0.5 text-[0.7rem] font-semibold tabular-nums shadow-md">
                +{more}
              </span>
            )}
          </span>
        </span>

        <span className="block mt-2.5 px-0.5">
          <span className="block text-sm font-medium leading-snug line-clamp-2">{name}</span>
          <span className="block text-xs text-muted truncate mt-0.5">
            {books.length} books{authors && ` · ${authors}`}
          </span>
        </span>
      </button>
    </li>
  );
}
