"use client";

import { useState } from "react";
import { Laurel } from "@/components/tarot/Botanical";
import Icon from "@/components/tarot/Icon";
import LibraryCard from "@/components/tarot/LibraryCard";
import SuitIcon from "@/components/tarot/SuitIcon";
import {
  DECK,
  ELEMENT_LABEL,
  SUITS,
  SUIT_LABEL,
  filterCards,
  librarySections,
  type LibraryFilter,
  type LibrarySection,
} from "@/lib/tarot/deck";

const FILTERS: { value: LibraryFilter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "major", label: "Arcanos Maiores" },
  ...SUITS.map((suit) => ({ value: suit, label: SUIT_LABEL[suit] })),
];

/** The mark a filter or a section wears: the same suit marks the cards carry. */
function FilterMark({ filter, className = "h-[1.15em] w-[1.15em]" }: { filter: LibraryFilter; className?: string }) {
  if (filter === "all") return null;
  if (filter === "major") return <Icon name="major" className={className} />;
  return <SuitIcon suit={filter} className={className} />;
}

const countLabel = (n: number) => (n === 1 ? "1 carta" : `${n} cartas`);

function Section({ section, firstIndex }: { section: LibrarySection; firstIndex: number }) {
  const headingId = `estante-${section.key}`;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-6 sm:gap-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h2 id={headingId} className="flex items-center gap-3 font-display text-heading font-semibold text-parchment">
          <FilterMark filter={section.key} className="h-[0.8em] w-[0.8em] text-gold" />
          {section.label}
        </h2>
        <span className="label text-sand">
          {section.element && `${ELEMENT_LABEL[section.element]} · `}
          {countLabel(section.cards.length)}
        </span>
      </div>

      <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-6 md:grid-cols-5 lg:grid-cols-6">
        {section.cards.map((card, i) => (
          <LibraryCard
            key={card.id}
            card={card}
            className="rise"
            style={{ animationDelay: `${Math.min(firstIndex + i, 18) * 25}ms` }}
          />
        ))}
      </ul>
    </section>
  );
}

export default function Library() {
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");
  const cards = filterCards(DECK, filter, query);
  const sections = librarySections(cards);
  const firstIndex = sections.map((_, i) => sections.slice(0, i).reduce((n, s) => n + s.cards.length, 0));

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pb-8 pt-6 sm:px-10 sm:pt-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-semibold text-parchment">Biblioteca</h1>
        <p className="font-display text-voice italic text-sand">
          As 78 cartas, com o sentido normal e o invertido lado a lado.
        </p>
      </div>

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
        {countLabel(cards.length)}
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
        <div key={filter} className="mt-2 flex flex-col gap-16 sm:gap-24">
          {sections.map((section, i) => (
            <Section key={section.key} section={section} firstIndex={firstIndex[i]} />
          ))}
        </div>
      )}
    </main>
  );
}
