"use client";

import { useSyncExternalStore } from "react";
import { DEFAULT_DECK, getDeck, isDeckId, type Deck, type DeckId } from "@/lib/tarot/decks";

// The chosen deck is a display preference kept in localStorage — no reading
// is stored. The server renders the default; a different choice takes over on
// hydration without a mismatch, which is what useSyncExternalStore is for.

const KEY = "tarot-deck";
const listeners = new Set<() => void>();
/** Fallback for when storage is unavailable, so the select still works. */
let current: DeckId | null = null;

function subscribe(callback: () => void) {
  listeners.add(callback);
  window.addEventListener("storage", callback);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", callback);
  };
}

function readDeckId(): DeckId {
  try {
    const stored = localStorage.getItem(KEY);
    return isDeckId(stored) ? stored : DEFAULT_DECK;
  } catch {
    return current ?? DEFAULT_DECK;
  }
}

export function setDeck(id: DeckId) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // Storage blocked: `current` keeps the choice until the page closes.
  }
  current = id;
  listeners.forEach((listener) => listener());
}

export function useDeck(): Deck {
  const id = useSyncExternalStore(
    subscribe,
    readDeckId,
    () => DEFAULT_DECK,
  );
  return getDeck(id);
}
