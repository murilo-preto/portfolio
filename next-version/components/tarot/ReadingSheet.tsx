"use client";

import { forwardRef } from "react";
import type { Drawn } from "@/lib/tarot/draw";
import type { Layout } from "@/lib/tarot/types";
import { cardSubtitle, toRoman } from "@/lib/tarot/deck";
import { CardFace } from "./CardFace";
import { LaurelRule } from "./Botanical";
import Icon from "./Icon";
import { useDeck } from "./useDeck";

// One reading laid out as a page: the cards, then each position's card with
// the meaning of the orientation it came in. It is what the PDF prints and
// what the PNG pictures, so the two exports always match. Light parchment,
// for paper and for sharing.

function formatDate(date: Date): string {
  return date.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

interface Props {
  layout: Layout;
  cards: Drawn[];
  question: string;
  date: Date;
}

const ReadingSheet = forwardRef<HTMLDivElement, Props>(function ReadingSheet(
  { layout, cards, question, date },
  ref,
) {
  const deck = useDeck();
  const numbered = layout.positions.length > 1;
  const cols = Math.max(...layout.positions.map((p) => p.col));

  return (
    <div ref={ref} className="paper flex flex-col gap-8 bg-parchment px-12 py-12 text-sepia">
      <header className="flex items-end justify-between gap-6 border-b border-line-paper pb-4">
        <div className="flex flex-col gap-1">
          <span className="font-display text-brand italic">Tarot</span>
          <span className="label text-sepia-label">{layout.name}</span>
        </div>
        <span className="text-small text-sepia-soft">{formatDate(date)}</span>
      </header>

      {question.trim() && (
        <p className="text-center font-display text-voice italic">
          “{question.trim()}”
        </p>
      )}

      <div
        className="mx-auto grid w-full max-w-[680px] justify-center gap-8"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 190px))` }}
      >
        {layout.positions.map((position, i) => (
          <div
            key={position.name}
            className="flex flex-col items-center gap-3"
            style={{ gridRow: position.row, gridColumn: position.col }}
          >
            <div className="w-full" style={{ aspectRatio: deck.aspect }}>
              <CardFace card={cards[i].card} reversed={cards[i].reversed} eager />
            </div>
            <span className="label text-center text-sepia-label">
              {numbered && `${toRoman(i + 1)} · `}
              {position.name}
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-7">
        {layout.positions.map((position, i) => {
          const { card, reversed } = cards[i];
          const shown = reversed ? card.reversed : card.upright;
          return (
            <section key={position.name} className="flex break-inside-avoid flex-col gap-2.5 border-t border-line-paper pt-5">
              <span className="label text-sepia-label">
                {numbered && `${toRoman(i + 1)} · `}
                {position.name} — {position.role}
              </span>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2 className="font-display text-heading font-semibold">{card.name}</h2>
                <span
                  className={`label inline-flex items-center gap-1.5 ${reversed ? "text-wine" : "text-sepia-label"}`}
                >
                  <Icon name={reversed ? "reversed" : "upright"} className="h-3.5 w-3.5" />
                  {reversed ? "Invertida" : "Normal"}
                </span>
              </div>
              <span className="text-small text-sepia-soft">
                {card.arcana === "major" ? `${toRoman(card.number)} · ` : ""}
                {cardSubtitle(card)}
              </span>
              <p className={`italic ${reversed ? "text-wine" : ""}`}>{shown.keywords.join(" · ")}</p>
              {shown.meaning.map((p, j) => (
                <p key={j} className="text-prose">
                  {p}
                </p>
              ))}
              <p className="text-small italic text-sepia-soft">Dica · {position.hint}</p>
            </section>
          );
        })}
      </div>

      <LaurelRule tone="paper" />

      {deck.credit && (
        <footer className="-mt-4 text-meta leading-relaxed text-sepia-soft">
          {deck.credit.map((part) => part.text + (part.href ? ` (${part.href})` : "")).join("")}
        </footer>
      )}
    </div>
  );
});

export default ReadingSheet;
