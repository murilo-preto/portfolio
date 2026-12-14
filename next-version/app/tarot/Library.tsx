"use client";

import { useState } from "react";
import { Laurel } from "@/components/tarot/Botanical";
import LibraryCard from "@/components/tarot/LibraryCard";
import LibraryFilters, { FilterMark } from "@/components/tarot/LibraryFilters";
import {
  DECK,
  ELEMENT_LABEL,
  filterCards,
  librarySections,
  type LibraryFilter,
  type LibrarySection,
} from "@/lib/tarot/deck";

const countLabel = (n: number) => (n === 1 ? "1 carta" : `${n} cartas`);

function Section({ section, firstIndex }: { section: LibrarySection; firstIndex: number }) {
  const headingId = `estante-${section.key}`;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-6 sm:gap-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 id={headingId} className="flex items-center gap-3 font-display text-heading font-semibold text-parchment">
          <FilterMark filter={section.key} className="h-[0.8em] w-[0.8em] text-gold" />
          {section.label}
        </h3>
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
    <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pb-8 pt-6 sm:px-10 sm:pt-8">
      <div className="flex flex-col gap-2">
        <h2 id="biblioteca-titulo" className="font-display text-title font-semibold text-parchment">
          Biblioteca
        </h2>
        <p className="font-display text-voice italic text-sand">
          As 78 cartas, com o sentido normal e o invertido lado a lado.
        </p>
      </div>

      <LibraryFilters filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} />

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
    </div>
  );
}
