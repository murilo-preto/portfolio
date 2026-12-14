"use client";

import type { Choice } from "@/lib/tarot/quiz";
import { CardFace } from "./CardFace";
import Icon from "./Icon";
import { useDeck } from "./useDeck";

/**
 * Where a choice stands: open to answer, or, once answered, the right one,
 * the wrong one picked, or one of the rest. Right is the section's gold
 * selection; wrong is wine, the reversed card's colour. Never green, which
 * belongs to the plants.
 */
export type ChoiceState = "open" | "right" | "wrong" | "rest";

function Mark({ state }: { state: ChoiceState }) {
  if (state !== "right" && state !== "wrong") return null;
  const right = state === "right";
  return (
    <span
      className={`absolute -right-2 -top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full ${
        right ? "bg-gold text-leather-deep" : "bg-wine text-parchment"
      }`}
    >
      <Icon name={right ? "check" : "close"} className="h-4 w-4" />
      <span className="sr-only">{right ? "Resposta certa" : "Sua resposta"}</span>
    </span>
  );
}

const boxState: Record<ChoiceState, string> = {
  open: "border-line bg-leather-deep text-parchment hover:border-brass",
  right: "border-gold bg-leather-lit text-parchment-bright ring-1 ring-gold",
  wrong: "border-wine bg-wine/40 text-parchment",
  // On a phone, or any short window, the choices that were neither right
  // nor picked leave,
  // making room for the note on the answer.
  rest: "border-line bg-leather-deep text-sand opacity-50 max-sm:hidden max-lg:short:hidden",
};

const cardState: Record<ChoiceState, string> = {
  open: "transition-transform duration-300 hover:-translate-y-1.5 motion-reduce:hover:translate-y-0",
  right: "ring-2 ring-gold ring-offset-4 ring-offset-desk",
  wrong: "ring-2 ring-wine ring-offset-4 ring-offset-desk",
  rest: "opacity-50",
};

/** One answer to a question: a card, a set of keywords, or a word. */
export default function QuizChoice({
  choice,
  index,
  state,
  onPick,
  width,
  className = "",
}: {
  choice: Choice;
  index: number;
  state: ChoiceState;
  onPick: () => void;
  /** A card choice's width in px. */
  width?: number;
  className?: string;
}) {
  const deck = useDeck();
  const answered = state !== "open";
  // The number key that picks it, shown while the question is open.
  const key = (
    <span className="label shrink-0 text-sand-dim" aria-hidden="true">
      {index + 1}
    </span>
  );

  if (choice.type === "card") {
    // Sized by the desk (`width`), which fits the cards to the room left.
    return (
      <div className={`flex flex-col items-center gap-1 ${className}`} style={{ width }}>
        <button
          type="button"
          onClick={onPick}
          disabled={answered}
          aria-label={choice.card.name}
          style={{ aspectRatio: deck.aspect }}
          className={`relative block w-full rounded-[10px] disabled:cursor-default ${cardState[state]}`}
        >
          <Mark state={state} />
          <CardFace card={choice.card} size="thumb" eager />
        </button>
        {/* One line, always there, so the cards don't move when the keys go.
            The typographic deck prints its own name; the others are told
            apart by the name underneath. */}
        <span className="flex h-6 w-full items-center justify-center gap-2 text-small leading-tight text-sand">
          {!answered && key}
          {deck.illustrated && (
            <span className="truncate" aria-hidden="true">
              {choice.card.name}
            </span>
          )}
        </span>
      </div>
    );
  }

  const label =
    choice.type === "keywords" ? choice.keywords.join(" · ") : choice.label;

  return (
    <button
      type="button"
      onClick={onPick}
      disabled={answered}
      className={`relative flex min-h-11 w-full items-center gap-3 rounded border px-3 py-2 text-left text-small max-lg:short:min-h-10 max-lg:short:py-1.5 max-lg:short:leading-snug sm:px-4 sm:py-3 sm:text-ui transition-colors duration-200 disabled:cursor-default ${boxState[state]}`}
    >
      <Mark state={state} />
      {!answered && key}
      {choice.type === "orientation" && (
        <Icon name={choice.reversed ? "reversed" : "upright"} className="h-5 w-5 shrink-0 text-brass" />
      )}
      <span className={choice.type === "keywords" ? "" : "font-display text-voice"}>{label}</span>
    </button>
  );
}
