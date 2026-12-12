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
