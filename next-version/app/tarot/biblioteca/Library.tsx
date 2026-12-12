"use client";

import Link from "next/link";
import { useState } from "react";
import { CardFace } from "@/components/tarot/CardFace";
import { DECK, SUITS, SUIT_LABEL, filterCards, type LibraryFilter } from "@/lib/tarot/deck";

const FILTERS: { value: LibraryFilter; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "major", label: "Arcanos Maiores" },
  ...SUITS.map((suit) => ({ value: suit, label: SUIT_LABEL[suit] })),
];

export default function Library() {
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");
  const cards = filterCards(DECK, filter, query);

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 pb-16 pt-6 sm:px-10 sm:pt-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div role="radiogroup" aria-label="Filtrar" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const active = f.value === filter;
            return (
              <button
                key={f.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setFilter(f.value)}
                className={`min-h-11 rounded border px-4 text-base transition-colors ${
                  active
                    ? "border-brass bg-[#3a2a1d] text-[#f0e4cb]"
                    : "border-line text-sand hover:text-parchment"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
        <label className="flex flex-col gap-1.5 lg:w-72">
          <span className="label text-sand">Buscar</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nome da carta"
            className="border-b border-line bg-transparent pb-2 pt-1 font-display text-[20px] italic text-parchment outline-none placeholder:text-[#8f7e66] focus:border-brass"
          />
        </label>
      </div>

      <p className="text-[15px] text-sand" aria-live="polite">
        {cards.length === 1 ? "1 carta" : `${cards.length} cartas`}
      </p>

      {cards.length === 0 ? (
        <p className="py-16 text-center font-display text-[22px] italic text-sand">
          Nenhuma carta com esse nome.
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 sm:gap-6 md:grid-cols-5 lg:grid-cols-6">
          {cards.map((card) => (
            <li key={card.id}>
              <Link
                href={`/tarot/biblioteca/${card.id}`}
                className="block aspect-[19/32] rounded-[10px] transition-transform hover:-translate-y-1 motion-reduce:hover:translate-y-0"
                aria-label={card.name}
              >
                <CardFace card={card} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
