"use client";

import { useEffect, useRef, useState } from "react";
import type { Card, Layout } from "@/lib/tarot/types";
import { DECK, ELEMENT_LABEL, filterCards, librarySections, toRoman, type LibraryFilter } from "@/lib/tarot/deck";
import { CardFace } from "./CardFace";
import { Segmented } from "./Controls";
import Icon from "./Icon";
import LibraryFilters, { FilterMark } from "./LibraryFilters";
import { useDeck } from "./useDeck";

/** A card chosen for one position of the layout; an empty id is a place still open. */
export interface Choice {
  cardId: string;
  reversed: boolean;
}

/** "II · Presente", or the name alone when the layout has one place. */
function positionTitle(layout: Layout, index: number): string {
  const name = layout.positions[index].name;
  return layout.positions.length > 1 ? `${toRoman(index + 1)} · ${name}` : name;
}

function ChooserCard({
  card,
  current,
  taken,
  onChoose,
}: {
  card: Card;
  current: boolean;
  taken: boolean;
  onChoose: () => void;
}) {
  const deck = useDeck();
  return (
    <li>
      <button
        type="button"
        onClick={onChoose}
        disabled={taken}
        aria-pressed={current}
        aria-label={taken ? `${card.name}, já está em outra posição` : card.name}
        className="group block w-full rounded-[10px] text-left disabled:cursor-not-allowed"
      >
        <span
          style={{ aspectRatio: deck.aspect }}
          className={`block rounded-[10px] transition-transform duration-300 group-hover:-translate-y-1 group-disabled:translate-y-0! motion-reduce:group-hover:translate-y-0 ${
            current ? "ring-2 ring-gold ring-offset-2 ring-offset-ink" : ""
          } ${taken ? "opacity-30" : ""}`}
        >
          <CardFace card={card} size="thumb" />
        </span>
        {deck.illustrated && (
          <span className={`mt-1.5 block text-center text-small leading-tight ${current ? "text-parchment" : "text-sand"}`}>
            {card.name}
          </span>
        )}
      </button>
    </li>
  );
}

/**
 * Choosing a card for a place on the desk, laid out like the library: the
 * same filters and search, the cards in their groups. The places run along
 * the top, so a whole spread is chosen without closing it; a card already
 * on another place can't be chosen twice. A native modal <dialog>, so focus,
 * Escape and the page behind are the browser's to handle.
 */
export default function CardChooser({
  open,
  layout,
  position,
  choices,
  onPosition,
  onChange,
  onChoose,
  onClose,
}: {
  open: boolean;
  layout: Layout;
  position: number;
  choices: Choice[];
  onPosition: (index: number) => void;
  /** The place's choice changed without a card being picked: its orientation. */
  onChange: (index: number, choice: Choice) => void;
  /** A card was picked for the place. */
  onChoose: (index: number, choice: Choice) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const stepsRef = useRef<HTMLOListElement>(null);
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // On a phone the places scroll sideways: keep the one being chosen in view.
  useEffect(() => {
    if (!open) return;
    stepsRef.current
      ?.querySelector('[aria-current="step"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  }, [open, position]);

  const choice = choices[position] ?? { cardId: "", reversed: false };
  const taken = new Set(choices.filter((_, i) => i !== position).map((c) => c.cardId).filter(Boolean));
  const sections = librarySections(filterCards(DECK, filter, query));

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // A click on the backdrop lands on the dialog itself.
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-labelledby="chooser-title"
      className="m-auto h-[min(900px,calc(100dvh-3rem))] max-h-none w-[min(1120px,calc(100vw-3rem))] max-w-none flex-col overflow-hidden rounded-md border border-line bg-ink p-0 text-parchment shadow-[0_30px_80px_rgba(0,0,0,0.75)] backdrop:bg-black/70 open:flex max-sm:h-dvh max-sm:w-full max-sm:rounded-none max-sm:border-0"
    >
      <div className="flex flex-col gap-4 border-b border-line-soft px-4 pb-4 pt-4 sm:gap-5 sm:px-8 sm:pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="label text-sand">Escolher carta</span>
            <h2 id="chooser-title" className="font-display text-heading font-semibold">
              {positionTitle(layout, position)}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <Segmented<"up" | "down">
              label="Orientação"
              value={choice.reversed ? "down" : "up"}
              onChange={(v) => onChange(position, { ...choice, reversed: v === "down" })}
              className="max-sm:hidden"
              options={[
                { value: "up", label: "Normal" },
                { value: "down", label: "Invertida" },
              ]}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="-mr-2 flex h-11 w-11 items-center justify-center rounded text-sand transition-colors hover:text-parchment"
            >
              <Icon name="close" className="h-6 w-6" />
            </button>
          </div>
        </div>

        {layout.positions.length > 1 && (
          <ol ref={stepsRef} className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0" aria-label="Posições">
            {layout.positions.map((p, i) => {
              const card = choices[i]?.cardId ? DECK.find((c) => c.id === choices[i].cardId) : undefined;
              const active = i === position;
              return (
                <li key={p.name} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onPosition(i)}
                    aria-current={active ? "step" : undefined}
                    className={`flex min-h-11 min-w-[9.5rem] flex-col items-start rounded border px-3 py-1.5 text-left transition-colors duration-200 ${
                      active ? "border-brass bg-leather-lit" : "border-line bg-leather-deep hover:border-frame"
                    }`}
                  >
                    <span className={`label ${active ? "text-gold" : "text-sand"}`}>{positionTitle(layout, i)}</span>
                    <span className={`text-small ${card ? "text-parchment" : "italic text-sand-dim"}`}>
                      {card ? `${card.name}${choices[i].reversed ? " (invertida)" : ""}` : "a escolher"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}

        <Segmented<"up" | "down">
          label="Orientação"
          value={choice.reversed ? "down" : "up"}
          onChange={(v) => onChange(position, { ...choice, reversed: v === "down" })}
          className="sm:hidden"
          options={[
            { value: "up", label: "Normal" },
            { value: "down", label: "Invertida" },
          ]}
        />

        <LibraryFilters filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} />
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-10 pt-6 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin] sm:px-8">
        {sections.length === 0 ? (
          <p className="py-16 text-center font-display text-voice italic text-sand">Nenhuma carta com esse nome.</p>
        ) : (
          <div className="flex flex-col gap-10">
            {sections.map((section) => (
              <section key={section.key} aria-label={section.label} className="flex flex-col gap-4">
                <div className="flex items-center gap-3">
                  <FilterMark filter={section.key} className="h-5 w-5 text-gold" />
                  <h3 className="font-display text-voice font-semibold">{section.label}</h3>
                  {section.element && <span className="label text-sand">{ELEMENT_LABEL[section.element]}</span>}
                </div>
                <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-5 md:grid-cols-6 lg:grid-cols-8">
                  {section.cards.map((card) => (
                    <ChooserCard
                      key={card.id}
                      card={card}
                      current={card.id === choice.cardId}
                      taken={taken.has(card.id)}
                      onChoose={() => {
                        // The search was for this card; the next place starts afresh.
                        setQuery("");
                        onChoose(position, { ...choice, cardId: card.id });
                      }}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
}
