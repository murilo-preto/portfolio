"use client";

import Link from "next/link";
import { useState } from "react";
import { CardFace } from "@/components/tarot/CardFace";
import { Laurel } from "@/components/tarot/Botanical";
import Icon from "@/components/tarot/Icon";
import SuitIcon from "@/components/tarot/SuitIcon";
import { useDeck } from "@/components/tarot/useDeck";
import { DECK, SUITS, SUIT_LABEL, filterCards, type LibraryFilter } from "@/lib/tarot/deck";

const FILTERS: { value: LibraryFilter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "major", label: "Arcanos Maiores" },
  ...SUITS.map((suit) => ({ value: suit, label: SUIT_LABEL[suit] })),
];

/** The mark a filter wears: the same suit marks the cards carry. */
function FilterMark({ filter }: { filter: LibraryFilter }) {
  if (filter === "all") return null;
  if (filter === "major") return <Icon name="major" className="h-[1.15em] w-[1.15em]" />;
  return <SuitIcon suit={filter} className="h-[1.15em] w-[1.15em]" />;
}

export default function Library() {
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");
  const cards = filterCards(DECK, filter, query);
  const deck = useDeck();

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pb-8 pt-6 sm:px-10 sm:pt-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        {/* On a phone the filters scroll sideways in one row, rather than
            stacking three rows deep above the cards. */}
        <div
          role="radiogroup"
          aria-label="Filtrar"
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
                onClick={() => setFilter(f.value)}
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
        <label className="flex flex-col gap-1.5 lg:w-72">
          <span className="label text-sand max-sm:sr-only">Buscar</span>
          <span className="flex items-center gap-2.5 border-b border-line transition-colors focus-within:border-brass">
            <Icon name="search" className="h-5 w-5 text-sand" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nome da carta"
              className="w-full bg-transparent pb-2 pt-1 font-display text-voice italic text-parchment outline-none placeholder:text-sand-dim"
            />
          </span>
        </label>
      </div>

      <p className="text-small text-sand" aria-live="polite">
        {cards.length === 1 ? "1 carta" : `${cards.length} cartas`}
      </p>

      {cards.length === 0 ? (
        <div className="rise flex flex-col items-center gap-4 py-16">
          <Laurel className="h-8 w-28" />
          <p className="text-center font-display text-voice italic text-sand">
            Nenhuma carta com esse nome.
          </p>
        </div>
      ) : (
        // Keyed by the filter, so a new filter deals its cards in afresh.
        <ul key={filter} className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-6 md:grid-cols-5 lg:grid-cols-6">
          {cards.map((card, i) => (
            <li key={card.id} className="rise" style={{ animationDelay: `${Math.min(i, 18) * 25}ms` }}>
              <Link
                href={`/tarot/biblioteca/${card.id}`}
                style={{ aspectRatio: deck.aspect }}
                className="block rounded-[10px] transition-transform duration-300 hover:-translate-y-1.5 motion-reduce:hover:translate-y-0"
                aria-label={card.name}
              >
                <CardFace card={card} size="thumb" />
              </Link>
              {deck.illustrated && (
                <p className="mt-2 text-center text-small leading-tight text-sand" aria-hidden="true">
                  {card.name}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
