import type { Card } from "./types";

// Card faces. The typographic deck, the default, is drawn in components/tarot
// (CardFace, emblems). The illustrated decks are images under public/tarot/decks/<id>/,
// one file per card named by its card id, from github.com/mixvlad/TarotCards
// re-encoded to WebP: 480 px wide for the table and card pages, 240 px in
// thumb/ for the library grid. The ornamented back is shared by every deck.

export type DeckId = "rider-waite" | "soimoi" | "tipografico";
export type ImageSize = "full" | "thumb";

export interface CreditPart {
  text: string;
  href?: string;
}

export interface Deck {
  id: DeckId;
  name: string;
  /** One line under the name in the deck picker: who drew it, or what it is. */
  detail: string;
  /** CSS aspect-ratio of a card, so the table and the back follow the art. */
  aspect: string;
  /** Whether faces are images; the typographic deck draws its own. */
  illustrated: boolean;
  /** Shown in the notes at the foot of /tarot (#sobre). Soimoi's licence requires it. */
  credit?: CreditPart[];
}

export const DECKS: readonly Deck[] = [
  {
    id: "tipografico",
    name: "Tipográfico",
    detail: "Gravuras em traço, desenhadas aqui",
    aspect: "19 / 32",
    illustrated: false,
  },
  {
    id: "rider-waite",
    name: "Rider-Waite",
    detail: "Pamela Colman Smith, 1909",
    aspect: "3 / 5",
    illustrated: true,
    credit: [
      { text: "Cartas: Rider-Waite, ilustrações de Pamela Colman Smith (Rider & Company, 1909), em domínio público; scans restaurados por " },
      { text: "Steve P.", href: "https://steve-p.org/cards/RWSa.html" },
    ],
  },
  {
    id: "soimoi",
    name: "Soimoi",
    detail: "Mike Koz",
    aspect: "2 / 3",
    illustrated: true,
    credit: [
      { text: "Cartas: “Soimoi Tarot” por " },
      { text: "Mike Koz", href: "https://koz.tv/" },
      { text: ", licenciado sob " },
      { text: "CC BY 4.0", href: "https://creativecommons.org/licenses/by/4.0/" },
      { text: "." },
    ],
  },
];

export const DEFAULT_DECK: DeckId = "tipografico";

/** The card that stands for a deck in the picker. */
export const DECK_COVER_CARD = "maior-17-estrela";

export function isDeckId(value: unknown): value is DeckId {
  return DECKS.some((deck) => deck.id === value);
}

export function getDeck(id: DeckId): Deck {
  return DECKS.find((deck) => deck.id === id)!;
}

export function cardImageUrl(deck: Deck, card: Card, size: ImageSize = "full"): string {
  const dir = size === "thumb" ? `${deck.id}/thumb` : deck.id;
  return `/tarot/decks/${dir}/${card.id}.webp`;
}
