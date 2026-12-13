import type { Arcana, Card, Element, Suit } from "./types";
import { MAJORS } from "./cards/majors";
import { CUPS } from "./cards/cups";
import { SWORDS } from "./cards/swords";
import { WANDS } from "./cards/wands";
import { PENTACLES } from "./cards/pentacles";

/** The 78 cards, Majors first, then Copas, Espadas, Paus, Ouros. */
export const DECK: readonly Card[] = [
  ...MAJORS,
  ...CUPS,
  ...SWORDS,
  ...WANDS,
  ...PENTACLES,
];

const BY_ID = new Map(DECK.map((card) => [card.id, card]));

export function getCard(id: string): Card | undefined {
  return BY_ID.get(id);
}

export const SUITS: readonly Suit[] = ["cups", "swords", "wands", "pentacles"];

export const SUIT_LABEL: Record<Suit, string> = {
  cups: "Copas",
  swords: "Espadas",
  wands: "Paus",
  pentacles: "Ouros",
};

export const ELEMENT_LABEL: Record<Element, string> = {
  water: "Água",
  air: "Ar",
  fire: "Fogo",
  earth: "Terra",
};

export const ARCANA_LABEL: Record<Arcana, string> = {
  major: "Arcano Maior",
  minor: "Arcano Menor",
};

const ROMAN: [number, string][] = [
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

/** 0 has no Roman numeral; tarot prints it as "0". */
export function toRoman(n: number): string {
  if (n === 0) return "0";
  let out = "";
  let rest = n;
  for (const [value, glyph] of ROMAN) {
    while (rest >= value) {
      out += glyph;
      rest -= value;
    }
  }
  return out;
}

const COURT_SHORT: Record<number, string> = {
  1: "Ás",
  11: "Valete",
  12: "Cavaleiro",
  13: "Rainha",
  14: "Rei",
};

/** What the corner of a card shows: "IX" for a Major, "3" or "Rainha" for a Minor. */
export function cardNumeral(card: Card): string {
  if (card.arcana === "major") return toRoman(card.number);
  return COURT_SHORT[card.number] ?? String(card.number);
}

/** "Arcano Menor · Copas · Água" */
export function cardSubtitle(card: Card): string {
  const parts = [ARCANA_LABEL[card.arcana]];
  if (card.suit) parts.push(SUIT_LABEL[card.suit]);
  if (card.element) parts.push(ELEMENT_LABEL[card.element]);
  return parts.join(" · ");
}

/** Case- and accent-insensitive, for the library search. */
export function normalizeSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export type LibraryFilter = "all" | "major" | Suit;

export function filterCards(
  cards: readonly Card[],
  filter: LibraryFilter,
  query: string,
): Card[] {
  const q = normalizeSearch(query);
  return cards.filter((card) => {
    if (filter === "major" && card.arcana !== "major") return false;
    if (filter !== "all" && filter !== "major" && card.suit !== filter) return false;
    return q === "" || normalizeSearch(card.name).includes(q);
  });
}

/** The suit's element, which every Minor of the suit shares. */
export const SUIT_ELEMENT: Record<Suit, Element> = {
  cups: "water",
  swords: "air",
  wands: "fire",
  pentacles: "earth",
};

export interface LibrarySection {
  key: "major" | Suit;
  label: string;
  /** Minors only. */
  element?: Element;
  cards: Card[];
}

/**
 * The library's sections: the Majors, then one per suit, in deck order, each
 * holding the cards given that belong to it. A section with none is left out,
 * so a filter or a search shows only the sections it found something on.
 */
export function librarySections(cards: readonly Card[]): LibrarySection[] {
  const sections: LibrarySection[] = [
    { key: "major", label: "Arcanos Maiores", cards: cards.filter((c) => c.arcana === "major") },
    ...SUITS.map((suit) => ({
      key: suit,
      label: SUIT_LABEL[suit],
      element: SUIT_ELEMENT[suit],
      cards: cards.filter((c) => c.suit === suit),
    })),
  ];
  return sections.filter((s) => s.cards.length > 0);
}

/** Digits summed until one is left: 19 → 10 → 1. 0 stays 0. */
export function numerologicalReduction(n: number): number {
  let rest = n;
  while (rest > 9) {
    rest = String(rest)
      .split("")
      .reduce((sum, d) => sum + Number(d), 0);
  }
  return rest;
}

/**
 * Cards to read beside this one. A Minor's are the same card in the other
 * three suits; a Major's, the other Majors that reduce to the same digit
 * (I, X and XIX). The Fool reduces to nothing and has none.
 */
export function siblingCards(card: Card): Card[] {
  if (card.arcana === "minor") {
    return DECK.filter((c) => c.arcana === "minor" && c.number === card.number && c.id !== card.id);
  }
  if (card.number === 0) return [];
  const digit = numerologicalReduction(card.number);
  return DECK.filter(
    (c) => c.arcana === "major" && c.id !== card.id && c.number !== 0 && numerologicalReduction(c.number) === digit,
  );
}
