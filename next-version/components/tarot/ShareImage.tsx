"use client";

import { Fragment, forwardRef } from "react";
import type { Drawn } from "@/lib/tarot/draw";
import type { Layout } from "@/lib/tarot/types";
import { toRoman } from "@/lib/tarot/deck";
import { CardFace } from "./CardFace";
import { Drape, Laurel, PottedFern } from "./Botanical";
import Icon from "./Icon";
import { useDeck } from "./useDeck";

// The reading as a picture to send in a chat: the desk by candlelight in a
// walnut frame, the cards on its leather and, under each, its position, name
// and the keywords of the way it came up. No heading: the cards are the image. It is laid out at a phone's width
// (540 px, pictured at 2×), so once a messenger shrinks it to the screen its
// type still reads at arm's length. The full meanings stay in the printed
// ReadingSheet. Sizes come from .share-sheet in tarot.css, fixed, so the
// window it was made in cannot change the image. Nothing sways: it is a still.

/** One card's parts, each a row of the grid, so every column's keywords start level. */
const PARTS = 5;

interface Props {
  layout: Layout;
  cards: Drawn[];
  question: string;
}

const ShareImage = forwardRef<HTMLDivElement, Props>(function ShareImage(
  { layout, cards, question },
  ref,
) {
  const deck = useDeck();
  const numbered = layout.positions.length > 1;
  const cols = Math.max(...layout.positions.map((p) => p.col));
  const column = cols === 1 ? "minmax(0, 240px)" : "minmax(0, 1fr)";

  return (
    <div ref={ref} className="share-frame">
      <div className="share-room flex flex-col gap-5 px-6 pb-5 pt-7 text-parchment">
        {question.trim() && (
          <p className="px-4 text-center font-display text-voice italic text-parchment">
            “{question.trim()}”
          </p>
        )}

        <div className="relative">
          <div className="desk px-3 pb-6 pt-5">
            <div
              className="grid justify-center gap-x-3"
              style={{ gridTemplateColumns: `repeat(${cols}, ${column})` }}
            >
              {layout.positions.map((position, i) => {
                const { card, reversed } = cards[i];
                const shown = reversed ? card.reversed : card.upright;
                const row = (position.row - 1) * PARTS;
                const at = (part: number) => ({ gridColumn: position.col, gridRow: row + part });
                return (
                  <Fragment key={position.name}>
                    <span className="label pb-2.5 text-center text-sand" style={at(1)}>
                      {numbered && `${toRoman(i + 1)} · `}
                      {position.name}
                    </span>
                    <div className="w-full" style={{ ...at(2), aspectRatio: deck.aspect }}>
                      <CardFace card={card} reversed={reversed} eager />
                    </div>
                    <h2
                      className="pt-4 text-center font-display text-heading font-semibold text-parchment-bright"
                      style={at(3)}
                    >
                      {card.name}
                    </h2>
                    <span
                      className={`label inline-flex items-center justify-center gap-1 pt-1 ${reversed ? "text-gold" : "text-sand-dim"}`}
                      style={at(4)}
                    >
                      <Icon name={reversed ? "reversed" : "upright"} className="h-3.5 w-3.5" />
                      {reversed ? "Invertida" : "Normal"}
                    </span>
                    <ul
                      className={`flex flex-col gap-2 border-t border-line pt-3 mt-2.5 text-center font-display text-voice italic ${reversed ? "text-gold" : "text-parchment"}`}
                      style={at(5)}
                    >
                      {shown.keywords.map((word) => (
                        <li key={word}>{word}</li>
                      ))}
                    </ul>
                  </Fragment>
                );
              })}
            </div>
          </div>
          {/* Ivy round the desk's far corner, along its gilt border and down its side. */}
          <Drape run={96} drop={58} seed={4} leafScale={0.8} sway={false} className="right-0 top-0" />
        </div>

        <footer className="flex flex-col gap-3 pt-12">
          {/* A rule as a shelf, laurel at its centre, a fern potted on its left end. */}
          <div className="relative flex items-center gap-4" aria-hidden="true">
            <span className="h-px flex-1 bg-line" />
            <Laurel className="h-5 w-20 shrink-0" />
            <span className="h-px flex-1 bg-line" />
            <PottedFern className="absolute bottom-1/2 left-0 h-[64px]" />
          </div>
          {deck.credit && (
            <p className="text-center text-meta leading-relaxed text-sand-dim">
              {deck.credit.map((part) => part.text + (part.href ? ` (${part.href})` : "")).join("")}
            </p>
          )}
        </footer>
      </div>
    </div>
  );
});

export default ShareImage;
