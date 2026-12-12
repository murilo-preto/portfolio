import type { Card } from "./types";

/** One card on the table. */
export interface Drawn {
  card: Card;
  reversed: boolean;
}

/** Chance that a drawn card comes reversed, when reversals are on. */
export const REVERSED_CHANCE = 0.5;

/** Fisher–Yates on a copy. `random` is injectable so tests can pin it. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Shuffles the deck and takes `count` cards without repetition. */
export function draw(
  deck: readonly Card[],
  count: number,
  useReversed: boolean,
  random: () => number = Math.random,
): Drawn[] {
  if (count > deck.length) {
    throw new RangeError(`Cannot draw ${count} cards from a deck of ${deck.length}`);
  }
  return shuffle(deck, random)
    .slice(0, count)
    .map((card) => ({ card, reversed: useReversed && random() < REVERSED_CHANCE }));
}
