"use client";

import Image from "next/image";
import type { Card, Suit } from "@/lib/tarot/types";
import { ARCANA_LABEL, ELEMENT_LABEL, cardNumeral } from "@/lib/tarot/deck";
import { cardImageUrl, type Deck, type ImageSize } from "@/lib/tarot/decks";
import { ElementGlyph, MajorEmblem, RankMark } from "./emblems";
import SuitIcon from "./SuitIcon";
import { useDeck } from "./useDeck";

// Sizes inside a card are in container units (cqw), so one face serves the
// table, a phone's three-across row and the library grid alike. The parent
// sets the width; the card keeps tarot proportions (≈ 19 : 32).

/** Thin engraved corner flourish, mirrored into each corner by rotation. */
function Corner({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      className={`absolute h-[9cqw] w-[9cqw] ${className}`}
      aria-hidden="true"
    >
      <path d="M1 12V1h11" />
      <path d="M4 8V4h4" />
      <circle cx="4" cy="4" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

function Corners() {
  return (
    <>
      <Corner className="left-[3.5cqw] top-[3.5cqw]" />
      <Corner className="right-[3.5cqw] top-[3.5cqw] rotate-90" />
      <Corner className="bottom-[3.5cqw] right-[3.5cqw] rotate-180" />
      <Corner className="bottom-[3.5cqw] left-[3.5cqw] -rotate-90" />
    </>
  );
}

/** Each suit inks its marks in its own colour, so a suit reads at a glance. */
const SUIT_INK: Record<Suit, string> = {
  cups: "text-wine",
  swords: "text-sepia-mid",
  wands: "text-rust",
  pentacles: "text-ochre",
};

// Where the pips sit, in percent of the field: the playing-card layouts,
// so a count reads as a shape before it is counted.
const L = 26;
const R = 74;
const PIPS: Record<number, [number, number][]> = {
  2: [[50, 12], [50, 88]],
  3: [[50, 12], [50, 50], [50, 88]],
  4: [[L, 12], [R, 12], [L, 88], [R, 88]],
  5: [[L, 12], [R, 12], [50, 50], [L, 88], [R, 88]],
  6: [[L, 12], [R, 12], [L, 50], [R, 50], [L, 88], [R, 88]],
  7: [[L, 12], [R, 12], [50, 31], [L, 50], [R, 50], [L, 88], [R, 88]],
  8: [[L, 12], [R, 12], [50, 31], [L, 50], [R, 50], [50, 69], [L, 88], [R, 88]],
  9: [[L, 10], [R, 10], [L, 36.5], [R, 36.5], [50, 50], [L, 63.5], [R, 63.5], [L, 90], [R, 90]],
  10: [[L, 10], [R, 10], [50, 23], [L, 36.5], [R, 36.5], [L, 63.5], [R, 63.5], [50, 77], [L, 90], [R, 90]],
};

/** The Ace: the suit's mark alone, in a ring of rays. */
function AceEmblem({ suit }: { suit: Suit }) {
  return (
    <div className={`relative flex h-[58cqw] w-[58cqw] items-center justify-center ${SUIT_INK[suit]}`}>
      <svg viewBox="0 0 60 60" fill="none" stroke="currentColor" strokeWidth="0.8" className="absolute inset-0" aria-hidden="true">
        <circle cx="30" cy="30" r="27" strokeDasharray="0.6 2.2" strokeLinecap="round" />
        <circle cx="30" cy="30" r="22" opacity="0.5" />
      </svg>
      <SuitIcon suit={suit} className="h-[34cqw] w-[34cqw]" strokeWidth={1} />
    </div>
  );
}

/** A court card: its rank's mark over the suit's, in an arched niche. */
function CourtEmblem({ suit, rank }: { suit: Suit; rank: number }) {
  return (
    <div className="flex h-[66cqw] w-[52cqw] flex-col items-center justify-center gap-[2.5cqw] rounded-t-full border border-frame/70 pt-[6cqw]">
      <RankMark rank={rank} className="h-[21cqw] w-[21cqw] text-sepia" />
      <span className="h-px w-[22cqw] bg-frame/60" />
      <SuitIcon suit={suit} className={`h-[28cqw] w-[28cqw] ${SUIT_INK[suit]}`} strokeWidth={1.1} />
    </div>
  );
}

function PipEmblem({ suit, count }: { suit: Suit; count: number }) {
  const size = count > 8 ? "h-[14cqw] w-[14cqw]" : count > 6 ? "h-[16cqw] w-[16cqw]" : "h-[18cqw] w-[18cqw]";
  return (
    <div className={`relative h-[76cqw] w-[58cqw] ${SUIT_INK[suit]}`}>
      {PIPS[count].map(([x, y], i) => (
        <SuitIcon
          key={i}
          suit={suit}
          className={`absolute -translate-x-1/2 -translate-y-1/2 ${size}`}
          style={{ left: `${x}%`, top: `${y}%` }}
        />
      ))}
    </div>
  );
}

function Emblem({ card }: { card: Card }) {
  if (card.arcana === "major") {
    return <MajorEmblem number={card.number} className="h-[66cqw] w-[66cqw] text-sepia" />;
  }
  const suit = card.suit!;
  if (card.number === 1) return <AceEmblem suit={suit} />;
  if (card.rank === "court") return <CourtEmblem suit={suit} rank={card.number} />;
  return <PipEmblem suit={suit} count={card.number} />;
}

interface FaceProps {
  card: Card;
  /** Upside down, as on the table. */
  reversed?: boolean;
  /** `thumb` for the library grid; illustrated decks only. */
  size?: ImageSize;
  /** Load at once rather than when scrolled near: cards about to be turned. */
  eager?: boolean;
}

/** Front of a card, in the deck chosen in the header. */
export function CardFace(props: FaceProps) {
  return <DeckCardFace deck={useDeck()} {...props} />;
}

/** Front of a card in a given deck, whichever is chosen: for the deck picker. */
export function DeckCardFace({ deck, ...props }: FaceProps & { deck: Deck }) {
  if (!deck.illustrated) return <TypographicFace {...props} />;
  const { card, reversed = false, size = "full", eager = false } = props;
  return (
    <div className="@container h-full w-full">
      <div className="relative h-full w-full overflow-hidden rounded-[4cqw] bg-parchment-aged shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
        <Image
          src={cardImageUrl(deck, card, size)}
          alt={card.name}
          fill
          unoptimized
          loading={eager ? "eager" : "lazy"}
          className={`object-cover ${reversed ? "rotate-180" : ""}`}
        />
      </div>
    </div>
  );
}

/** A card face at the chosen deck's proportions, for pages that set only a width. */
export function CardFigure({ className = "", ...props }: FaceProps & { className?: string }) {
  const deck = useDeck();
  return (
    <div className={className} style={{ aspectRatio: deck.aspect }}>
      <CardFace {...props} />
    </div>
  );
}

/**
 * The typographic deck, drawn here: numeral, engraving and name. A Major has
 * a double rule and its numeral between dashes; a Minor a single rule, its
 * suit's colour and its element's sign under the name.
 */
function TypographicFace({ card, reversed = false }: FaceProps) {
  const major = card.arcana === "major";
  return (
    <div className="@container h-full w-full">
      <div className="paper h-full w-full rounded-[5cqw] bg-parchment-aged p-[5cqw] text-sepia shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
        <div
          className={`relative flex h-full flex-col items-center justify-between rounded-[3cqw] border border-frame px-[5cqw] pb-[7cqw] pt-[8cqw] text-frame ${
            reversed ? "rotate-180" : ""
          }`}
        >
          {major && (
            <span className="pointer-events-none absolute inset-[1.6cqw] rounded-[2cqw] border border-frame/50" aria-hidden="true" />
          )}
          <Corners />
          <span className="flex items-center gap-[2.5cqw] font-display text-[12cqw] font-semibold leading-none text-sepia lining-nums @max-[150px]:text-[14cqw]">
            {major && <span className="h-px w-[7cqw] bg-frame" aria-hidden="true" />}
            {cardNumeral(card)}
            {major && <span className="h-px w-[7cqw] bg-frame" aria-hidden="true" />}
          </span>
          <div className="flex flex-1 items-center justify-center py-[3cqw]">
            <Emblem card={card} />
          </div>
          <div className="text-center">
            <div className="font-display text-[10.5cqw] font-semibold leading-[1.05] text-sepia @max-[150px]:text-[12.5cqw] @max-[150px]:leading-none">
              {card.name}
            </div>
            <div className="mt-[2cqw] flex items-center justify-center gap-[1.5cqw] text-[5.5cqw] uppercase tracking-[0.18em] text-sepia-label @max-[140px]:hidden">
              {card.element && !major && (
                <ElementGlyph element={card.element} className={`h-[5.5cqw] w-[5.5cqw] ${SUIT_INK[card.suit!]}`} />
              )}
              {major ? ARCANA_LABEL.major : ELEMENT_LABEL[card.element!]}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The ornamented back, shared by every deck until deck themes arrive. */
export function CardBack() {
  return (
    <div className="@container h-full w-full">
      <div className="h-full w-full rounded-[5cqw] bg-leather p-[5cqw] shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
        <div className="relative flex h-full items-center justify-center rounded-[3cqw] border border-frame text-brass">
          <Corners />
          <svg
            viewBox="0 0 120 200"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.1"
            className="h-[80%] w-[70%]"
            aria-hidden="true"
          >
            <circle cx="60" cy="100" r="34" />
            <circle cx="60" cy="100" r="22" />
            <path d="M60 40v120M0 100h120M30 70l60 60M90 70l-60 60" opacity="0.7" />
            <path d="M66 90a12 12 0 1 0 0 20a9 9 0 1 1 0-20z" />
            <path d="M60 10l6 12-6 6-6-6zM60 190l6-12-6-6-6 6z" />
            <circle cx="60" cy="100" r="46" strokeDasharray="1.5 3" opacity="0.6" />
          </svg>
        </div>
      </div>
    </div>
  );
}
