"use client";

import Icon from "./Icon";
import SuitIcon from "./SuitIcon";
import { SUITS, SUIT_LABEL, type LibraryFilter } from "@/lib/tarot/deck";

const FILTERS: { value: LibraryFilter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "major", label: "Arcanos Maiores" },
  ...SUITS.map((suit) => ({ value: suit, label: SUIT_LABEL[suit] })),
];

/** The mark a filter or a group wears: the same suit marks the cards carry. */
export function FilterMark({
  filter,
  className = "h-[1.15em] w-[1.15em]",
}: {
  filter: LibraryFilter;
  className?: string;
}) {
  if (filter === "all") return null;
  if (filter === "major") return <Icon name="major" className={className} />;
  return <SuitIcon suit={filter} className={className} />;
}

/**
 * The scope buttons alone: the arcana and the four suits. The library's
 * filter, and the scope of a round of the study game.
 */
export function FilterRadios({
  filter,
  onFilter,
  label = "Filtrar",
}: {
  filter: LibraryFilter;
  onFilter: (filter: LibraryFilter) => void;
  label?: string;
}) {
  // On a phone the filters scroll sideways in one row, rather than
  // stacking three rows deep above the cards.
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {FILTERS.map((f) => {
        const active = f.value === filter;
        return (
          <button
            key={f.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onFilter(f.value)}
            className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded border px-4 text-ui transition-colors duration-200 ${
              active
                ? "border-brass bg-leather-lit text-parchment-bright"
                : "border-line bg-leather-deep text-sand hover:border-frame hover:text-parchment"
            }`}
          >
            <FilterMark filter={f.value} />
            {f.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * The library's filters and search, shared by the library page and the card
 * chooser on the reading desk, so finding a card works the same in both.
 */
export default function LibraryFilters({
  filter,
  onFilter,
  query,
  onQuery,
}: {
  filter: LibraryFilter;
  onFilter: (filter: LibraryFilter) => void;
  query: string;
  onQuery: (query: string) => void;
}) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <FilterRadios filter={filter} onFilter={onFilter} />
      <label className="flex flex-col gap-1.5 lg:w-72">
        <span className="label text-sand max-sm:sr-only">Buscar</span>
        <span className="flex items-center gap-2.5 border-b border-line transition-colors focus-within:border-brass">
          <Icon name="search" className="h-5 w-5 text-sand" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="Nome da carta"
            className="w-full bg-transparent pb-2 pt-1 font-display text-voice italic text-parchment outline-none placeholder:text-sand-dim"
          />
        </span>
      </label>
    </div>
  );
}
