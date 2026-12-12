import type { Card } from "@/lib/tarot/types";
import { ARCANA_LABEL, cardNumeral } from "@/lib/tarot/deck";
import SuitIcon from "./SuitIcon";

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

/** The Majors' provisional emblem: a sun of sixteen rays around a ring. */
function MajorEmblem() {
  const rays = Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8;
    const r1 = i % 2 === 0 ? 17 : 19;
    const r2 = i % 2 === 0 ? 28 : 24;
    return (
      <line
        key={i}
        x1={30 + r1 * Math.cos(a)}
        y1={30 + r1 * Math.sin(a)}
        x2={30 + r2 * Math.cos(a)}
        y2={30 + r2 * Math.sin(a)}
      />
    );
  });
  return (
    <svg
      viewBox="0 0 60 60"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      className="h-[44cqw] w-[44cqw] text-sepia-soft"
      aria-hidden="true"
    >
      <circle cx="30" cy="30" r="14" />
      <circle cx="30" cy="30" r="10.5" strokeDasharray="1 2" />
      {rays}
    </svg>
  );
}

/** Pip cards show their count of suit marks; court cards one large mark. */
function MinorEmblem({ card }: { card: Card }) {
  const suit = card.suit!;
  const ink = suit === "cups" ? "text-wine" : "text-sepia-soft";
  if (card.rank === "court" || card.number === 1) {
    return <SuitIcon suit={suit} className={`h-[40cqw] w-[40cqw] ${ink}`} strokeWidth={1} />;
  }
  const cols = card.number <= 3 ? 1 : card.number <= 8 ? 2 : 3;
  return (
    <div
      className={`grid justify-items-center gap-[2.5cqw] ${ink}`}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: card.number }, (_, i) => (
        <SuitIcon
          key={i}
          suit={suit}
          className={card.number > 6 ? "h-[12cqw] w-[12cqw]" : "h-[15cqw] w-[15cqw]"}
        />
      ))}
    </div>
  );
}

/** Front of a card. `reversed` turns its contents upside down, as on the table. */
export function CardFace({ card, reversed = false }: { card: Card; reversed?: boolean }) {
  return (
    <div className="@container h-full w-full">
    <div className="paper h-full w-full rounded-[5cqw] bg-parchment-aged p-[5cqw] text-sepia shadow-[0_18px_40px_rgba(0,0,0,0.55)]">
      <div
        className={`relative flex h-full flex-col items-center justify-between rounded-[3cqw] border border-frame px-[5cqw] py-[9cqw] text-frame ${
          reversed ? "rotate-180" : ""
        }`}
      >
        <Corners />
        <span className="font-display text-[13cqw] font-semibold leading-none text-sepia">
          {cardNumeral(card)}
        </span>
        <div className="flex flex-1 items-center justify-center py-[4cqw]">
          {card.arcana === "major" ? <MajorEmblem /> : <MinorEmblem card={card} />}
        </div>
        <div className="text-center">
          <div className="font-display text-[11cqw] font-semibold leading-[1.05] text-sepia">
            {card.name}
          </div>
          <div className="mt-[2cqw] text-[6cqw] uppercase tracking-[0.18em] text-sepia-label @max-[140px]:hidden">
            {ARCANA_LABEL[card.arcana]}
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
