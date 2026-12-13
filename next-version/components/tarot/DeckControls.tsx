"use client";

import { useEffect, useId, useRef, useState } from "react";
import { getCard } from "@/lib/tarot/deck";
import { DECKS, DECK_COVER_CARD, type Deck } from "@/lib/tarot/decks";
import { DeckCardFace } from "./CardFace";
import Icon from "./Icon";
import { setDeck, useDeck } from "./useDeck";

// Choosing a deck is choosing how the cards look, so the picker shows them:
// the button carries a card of the current deck, and each choice in the list
// is a card, a name and who drew it. A listbox, keyboard-driven as one: the
// arrows move, Enter or Space choose, Escape and a click outside close.

const cover = getCard(DECK_COVER_CARD)!;

/** A small card of the deck, tilted as if just drawn from it. */
function DeckThumb({ deck, className = "" }: { deck: Deck; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block shrink-0 ${className}`}
      style={{ aspectRatio: deck.aspect }}
    >
      <DeckCardFace deck={deck} card={cover} size="thumb" eager />
    </span>
  );
}

export function DeckSelect({ className = "" }: { className?: string }) {
  const deck = useDeck();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const options = useRef<(HTMLLIElement | null)[]>([]);
  const listId = useId();

  function close(refocus: boolean) {
    setOpen(false);
    if (refocus) button.current?.focus();
  }

  function choose(next: Deck) {
    setDeck(next.id);
    close(true);
  }

  // Opening puts the focus on the deck in use, as a native select does.
  useEffect(() => {
    if (!open) return;
    options.current[DECKS.findIndex((d) => d.id === deck.id)]?.focus();
    function onPointerDown(e: PointerEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
    // Only on opening: moving between options must not pull focus back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function onListKeyDown(e: React.KeyboardEvent) {
    const at = options.current.findIndex((el) => el === document.activeElement);
    const move = (to: number) => {
      e.preventDefault();
      options.current[(to + DECKS.length) % DECKS.length]?.focus();
    };
    if (e.key === "ArrowDown") move(at + 1);
    else if (e.key === "ArrowUp") move(at - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(DECKS.length - 1);
    else if (e.key === "Escape") {
      e.preventDefault();
      close(true);
    } else if (e.key === "Tab") close(false);
    else if ((e.key === "Enter" || e.key === " ") && at >= 0) {
      e.preventDefault();
      choose(DECKS[at]);
    }
  }

  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={`Baralho: ${deck.name}`}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        className={`group flex h-11 items-center gap-2.5 rounded border pl-2 pr-2.5 text-ui transition-colors duration-200 ${
          open
            ? "border-brass bg-leather-lit text-parchment-bright"
            : "border-line bg-leather-deep text-parchment hover:border-frame"
        }`}
      >
        <DeckThumb
          deck={deck}
          className="h-[30px] -rotate-6 transition-transform duration-300 group-hover:rotate-0"
        />
        <span className="hidden sm:inline">{deck.name}</span>
        <Icon
          name="chevron"
          className={`h-4 w-4 text-sand transition-transform duration-300 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="rise absolute right-0 top-full z-50 mt-2 w-[min(320px,calc(100vw-2rem))] rounded-md border border-line bg-leather-deep p-1.5 shadow-[0_24px_50px_rgba(0,0,0,0.6)]">
          <div className="label px-3 pb-1 pt-2 text-sand" aria-hidden="true">
            Baralho
          </div>
          <ul id={listId} role="listbox" aria-label="Baralho" onKeyDown={onListKeyDown}>
            {DECKS.map((d, i) => {
              const current = d.id === deck.id;
              return (
                <li
                  key={d.id}
                  ref={(el) => {
                    options.current[i] = el;
                  }}
                  role="option"
                  aria-selected={current}
                  tabIndex={-1}
                  onClick={() => choose(d)}
                  className={`flex cursor-pointer items-center gap-3.5 rounded px-3 py-2.5 outline-none transition-colors duration-150 hover:bg-leather-lit focus-visible:bg-leather-lit focus-visible:outline-none ${
                    current ? "bg-leather" : ""
                  }`}
                >
                  <DeckThumb deck={d} className="h-14" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={`text-ui ${current ? "text-parchment-bright" : "text-parchment"}`}>
                      {d.name}
                    </span>
                    <span className="text-small leading-snug text-sand">{d.detail}</span>
                  </span>
                  {current && <Icon name="check" className="h-4 w-4 text-gold" />}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
