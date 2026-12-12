// The tarot section's data model. Identifiers are English, like the rest of
// the codebase; every string shown on the page is pt-BR and lives in the data
// or in `labels.ts`.

export type Arcana = "major" | "minor";
export type Suit = "cups" | "swords" | "wands" | "pentacles";
export type Rank = "pip" | "court";
export type Element = "water" | "air" | "fire" | "earth";

export interface Orientation {
  /** 3 to 5 short terms. */
  keywords: string[];
  /** 1 or 2 paragraphs, written from scratch in pt-BR. */
  meaning: string[];
}

export interface Card {
  /** Stable: `maior-00-louco`, `copas-01-as`, `ouros-14-rei`. */
  id: string;
  /** pt-BR display name: "O Louco", "Ás de Copas". */
  name: string;
  arcana: Arcana;
  /** 0–21 for the Majors (shown in Roman numerals), 1–14 for the Minors. */
  number: number;
  /** Minors only. */
  suit?: Suit;
  /** Minors only: 1–10 are pips, 11–14 (Valete, Cavaleiro, Rainha, Rei) court. */
  rank?: Rank;
  /** From the suit for the Minors; optional for the Majors. */
  element?: Element;
  upright: Orientation;
  reversed: Orientation;
}

export interface LayoutPosition {
  /** "Passado" */
  name: string;
  /** What the position asks of the card, shown above its meaning. */
  role: string;
  /** A short hint on how to read a card here. */
  hint: string;
  /** Grid coordinates, 1-based, so 3+1+1 or the Celtic Cross can be drawn later. */
  row: number;
  col: number;
}

export interface Layout {
  id: string;
  name: string;
  description: string;
  positions: LayoutPosition[];
}
