// The study game at /tarot/jogo: rounds of multiple-choice questions drawn
// from the card data, so it tests what the library teaches. Pure and
// DOM-free: `random` is injectable, as in `draw.ts`, so a round can be pinned.
// Nothing is stored; a round lives in the page's state and ends with it.

import type { Card, Element, Orientation } from "./types";
import { DECK, ELEMENT_LABEL, SUIT_ELEMENT, filterCards, toRoman, type LibraryFilter } from "./deck";
import { shuffle } from "./draw";

export type QuestionKind =
  /** A card's keywords: which card are they? */
  | "keywords-to-card"
  /** A card, upright or reversed: which keywords are its? */
  | "card-to-keywords"
  /** A card and one of its keyword sets: upright or reversed? */
  | "orientation"
  /** A Minor's element, or a Major's numeral. */
  | "attribute";

export type Choice =
  | { type: "card"; id: string; card: Card }
  | { type: "keywords"; id: string; keywords: string[] }
  | { type: "orientation"; id: string; reversed: boolean; label: string }
  | { type: "text"; id: string; label: string };

export interface Question {
  kind: QuestionKind;
  /** The card the question is about. */
  card: Card;
  /** Which of its meanings the question is about. */
  reversed: boolean;
  prompt: string;
  choices: Choice[];
  answerIndex: number;
}

export interface RoundSettings {
  scope: LibraryFilter;
  length: number;
  useReversed: boolean;
}

/** A short round's length. The long round asks about every card in scope. */
export const SHORT_ROUND = 10;

const CHOICES = 4;

const ELEMENTS: readonly Element[] = ["water", "air", "fire", "earth"];

export const ORIENTATION_LABEL = { upright: "Direita", reversed: "Invertida" } as const;

function meaning(card: Card, reversed: boolean): Orientation {
  return reversed ? card.reversed : card.upright;
}

/** Every keyword a card carries, either way up. */
function allKeywords(card: Card): string[] {
  return [...card.upright.keywords, ...card.reversed.keywords];
}

function overlaps(a: readonly string[], b: readonly string[]): boolean {
  const set = new Set(a);
  return b.some((k) => set.has(k));
}

/**
 * Up to `count` cards other than `card`, none sharing a keyword with `keywords`
 * in either orientation, so no question has two right answers. Taken from the
 * round's scope first and then from the whole deck, so a small scope still
 * fills its choices.
 */
function cleanDistractors(
  card: Card,
  keywords: readonly string[],
  pool: readonly Card[],
  count: number,
  random: () => number,
): Card[] {
  const ok = (c: Card) => c.id !== card.id && !overlaps(keywords, allKeywords(c));
  const inScope = shuffle(pool.filter(ok), random);
  const ids = new Set(pool.map((c) => c.id));
  const elsewhere = shuffle(
    DECK.filter((c) => !ids.has(c.id) && ok(c)),
    random,
  );
  return [...inScope, ...elsewhere].slice(0, count);
}

/** Puts the answer among the distractors at a random place. */
function place(answer: Choice, distractors: Choice[], random: () => number) {
  const choices = shuffle([answer, ...distractors], random);
  return { choices, answerIndex: choices.indexOf(answer) };
}

function keywordsToCard(card: Card, reversed: boolean, pool: readonly Card[], random: () => number): Question {
  const { keywords } = meaning(card, reversed);
  const others = cleanDistractors(card, keywords, pool, CHOICES - 1, random);
  const toChoice = (c: Card): Choice => ({ type: "card", id: c.id, card: c });
  return {
    kind: "keywords-to-card",
    card,
    reversed,
    prompt: "De qual carta são estas palavras?",
    ...place(toChoice(card), others.map(toChoice), random),
  };
}

function cardToKeywords(
  card: Card,
  reversed: boolean,
  pool: readonly Card[],
  useReversed: boolean,
  random: () => number,
): Question {
  const { keywords } = meaning(card, reversed);
  const choice = (id: string, kws: string[]): Choice => ({ type: "keywords", id, keywords: kws });
  const distractors: Choice[] = [];
  // With reversals on, the card's own other meaning is the sharpest wrong
  // answer: the face's orientation is what tells them apart.
  const other = meaning(card, !reversed).keywords;
  if (useReversed && !overlaps(keywords, other)) {
    distractors.push(choice(`${card.id}:${!reversed ? "r" : "u"}`, other));
  }
  for (const c of cleanDistractors(card, keywords, pool, CHOICES - 1 - distractors.length, random)) {
    const flip = useReversed && random() < 0.5;
    distractors.push(choice(`${c.id}:${flip ? "r" : "u"}`, meaning(c, flip).keywords));
  }
  return {
    kind: "card-to-keywords",
    card,
    reversed,
    prompt: "Quais palavras são desta carta?",
    ...place(choice(`${card.id}:${reversed ? "r" : "u"}`, keywords), distractors, random),
  };
}

function orientation(card: Card, reversed: boolean): Question {
  const choices: Choice[] = [
    { type: "orientation", id: "upright", reversed: false, label: ORIENTATION_LABEL.upright },
    { type: "orientation", id: "reversed", reversed: true, label: ORIENTATION_LABEL.reversed },
  ];
  return {
    kind: "orientation",
    card,
    reversed,
    prompt: "Estas palavras são da carta direita ou invertida?",
    choices,
    answerIndex: reversed ? 1 : 0,
  };
}

function attribute(card: Card, random: () => number): Question {
  if (card.suit) {
    const answer = SUIT_ELEMENT[card.suit];
    const choices: Choice[] = ELEMENTS.map((e) => ({ type: "text", id: e, label: ELEMENT_LABEL[e] }));
    return {
      kind: "attribute",
      card,
      reversed: false,
      prompt: `${card.name}: qual é o seu elemento?`,
      choices,
      answerIndex: ELEMENTS.indexOf(answer),
    };
  }
  // Wrong numerals near the right one, so the choice tests the number and
  // not how Roman numerals look.
  const near = shuffle(
    Array.from({ length: 22 }, (_, n) => n).filter((n) => n !== card.number && Math.abs(n - card.number) <= 5),
    random,
  ).slice(0, CHOICES - 1);
  const numeral = (n: number): Choice => ({ type: "text", id: String(n), label: n === 0 ? "0" : toRoman(n) });
  const choices = [card.number, ...near].sort((a, b) => a - b).map(numeral);
  return {
    kind: "attribute",
    card,
    reversed: false,
    prompt: `${card.name}: qual é o seu número?`,
    choices,
    answerIndex: choices.findIndex((c) => c.id === String(card.number)),
  };
}

/** The kind of a question, weighted toward the meanings over the facts. */
function pickKind(useReversed: boolean, random: () => number): QuestionKind {
  const r = random();
  if (useReversed) {
    if (r < 0.35) return "keywords-to-card";
    if (r < 0.7) return "card-to-keywords";
    if (r < 0.85) return "orientation";
    return "attribute";
  }
  if (r < 0.42) return "keywords-to-card";
  if (r < 0.84) return "card-to-keywords";
  return "attribute";
}

/** The cards a scope covers, and so the longest round it allows. */
export function scopeCards(scope: LibraryFilter): Card[] {
  return filterCards(DECK, scope, "");
}

/**
 * A round of questions, one per card, about distinct cards of the scope. A
 * round longer than the scope is cut to the scope's size: a suit has 14 cards.
 */
export function buildRound(settings: RoundSettings, random: () => number = Math.random): Question[] {
  const pool = scopeCards(settings.scope);
  const length = Math.min(settings.length, pool.length);
  return shuffle(pool, random)
    .slice(0, length)
    .map((card) => {
      const kind = pickKind(settings.useReversed, random);
      const reversed = settings.useReversed && kind !== "attribute" && random() < 0.5;
      switch (kind) {
        case "keywords-to-card":
          return keywordsToCard(card, reversed, pool, random);
        case "card-to-keywords":
          return cardToKeywords(card, reversed, pool, settings.useReversed, random);
        case "orientation":
          return orientation(card, reversed);
        case "attribute":
          return attribute(card, random);
      }
    });
}

// Scoring: 10 a right answer, and 2 more for each right answer before it in
// an unbroken run, up to 10 more. A wrong answer ends the run.

export const BASE_POINTS = 10;
export const STREAK_BONUS = 2;
export const MAX_BONUS = 10;

export interface Score {
  points: number;
  correct: number;
  streak: number;
  bestStreak: number;
}

export const EMPTY_SCORE: Score = { points: 0, correct: 0, streak: 0, bestStreak: 0 };

/** The points a right answer earns when it extends a run of `streak` before it. */
export function pointsFor(streak: number): number {
  return BASE_POINTS + Math.min(streak * STREAK_BONUS, MAX_BONUS);
}

export function scoreAnswer(score: Score, correct: boolean): Score {
  if (!correct) return { ...score, streak: 0 };
  const streak = score.streak + 1;
  return {
    points: score.points + pointsFor(score.streak),
    correct: score.correct + 1,
    streak,
    bestStreak: Math.max(score.bestStreak, streak),
  };
}

/** The most a round of `length` questions can score: every answer right. */
export function maxPoints(length: number): number {
  let total = 0;
  for (let i = 0; i < length; i++) total += pointsFor(i);
  return total;
}

/** The end-of-round title, by the share of the most a round could score. */
export function rankFor(points: number, max: number): string {
  const share = max > 0 ? points / max : 0;
  if (share >= 0.9) return "Mestre do Arcano";
  if (share >= 0.65) return "Adepto";
  if (share >= 0.4) return "Iniciado";
  return "Aprendiz";
}
