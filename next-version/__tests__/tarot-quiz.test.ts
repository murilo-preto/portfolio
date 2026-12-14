import { describe, expect, it } from "vitest";
import { SUIT_ELEMENT, getCard, type LibraryFilter } from "@/lib/tarot/deck";
import { aspectValue, fitCards } from "@/lib/tarot/fit";
import {
  BASE_POINTS,
  EMPTY_SCORE,
  MAX_BONUS,
  SHORT_ROUND,
  buildRound,
  maxPoints,
  pointsFor,
  rankFor,
  scopeCards,
  scoreAnswer,
  type Question,
} from "@/lib/tarot/quiz";

/** Deterministic PRNG (mulberry32), so a round can be pinned. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SCOPES: LibraryFilter[] = ["all", "major", "cups", "swords", "wands", "pentacles"];

/** Many rounds over every scope, both ways, so the rules hold beyond one draw. */
function manyRounds(): { scope: LibraryFilter; useReversed: boolean; round: Question[] }[] {
  const out = [];
  for (const scope of SCOPES) {
    for (const useReversed of [true, false]) {
      for (let seed = 1; seed <= 15; seed++) {
        const length = scopeCards(scope).length;
        out.push({ scope, useReversed, round: buildRound({ scope, length, useReversed }, seeded(seed)) });
      }
    }
  }
  return out;
}

const ROUNDS = manyRounds();
const QUESTIONS = ROUNDS.flatMap((r) => r.round.map((q) => ({ ...r, q })));

describe("quiz round", () => {
  it("has the requested length, about distinct cards of the scope", () => {
    const round = buildRound({ scope: "all", length: SHORT_ROUND, useReversed: true }, seeded(7));
    expect(round).toHaveLength(SHORT_ROUND);
    expect(new Set(round.map((q) => q.card.id)).size).toBe(SHORT_ROUND);
    for (const { scope, round: r } of ROUNDS) {
      const ids = new Set(scopeCards(scope).map((c) => c.id));
      expect(r.every((q) => ids.has(q.card.id))).toBe(true);
    }
  });

  it("is cut to the scope's size when asked for more", () => {
    expect(scopeCards("cups")).toHaveLength(14);
    expect(scopeCards("major")).toHaveLength(22);
    const round = buildRound({ scope: "cups", length: 22, useReversed: true }, seeded(3));
    expect(round).toHaveLength(14);
  });

  it("is the same round for the same seed", () => {
    const settings = { scope: "all" as const, length: SHORT_ROUND, useReversed: true };
    const ids = (r: Question[]) => r.map((q) => `${q.kind}:${q.card.id}:${q.choices.map((c) => c.id)}`);
    expect(ids(buildRound(settings, seeded(42)))).toEqual(ids(buildRound(settings, seeded(42))));
  });

  it("gives every question distinct choices and an answer among them", () => {
    for (const { q } of QUESTIONS) {
      const expected = q.kind === "orientation" ? 2 : 4;
      expect(q.choices).toHaveLength(expected);
      expect(new Set(q.choices.map((c) => c.id)).size).toBe(expected);
      expect(q.answerIndex).toBeGreaterThanOrEqual(0);
      expect(q.answerIndex).toBeLessThan(expected);
    }
  });

  it("puts the right answer at answerIndex", () => {
    for (const { q } of QUESTIONS) {
      const answer = q.choices[q.answerIndex];
      const own = (q.reversed ? q.card.reversed : q.card.upright).keywords;
      switch (q.kind) {
        case "keywords-to-card":
          expect(answer.type === "card" && answer.card.id).toBe(q.card.id);
          break;
        case "card-to-keywords":
          expect(answer.type === "keywords" && answer.keywords).toEqual(own);
          break;
        case "orientation":
          expect(answer.type === "orientation" && answer.reversed).toBe(q.reversed);
          break;
        case "attribute":
          expect(answer.type).toBe("text");
          if (q.card.suit) expect(answer.id).toBe(SUIT_ELEMENT[q.card.suit]);
          else expect(answer.id).toBe(String(q.card.number));
          break;
      }
    }
  });

  it("never offers a wrong card or keyword set that shares a keyword with the answer", () => {
    for (const { q } of QUESTIONS) {
      const own = new Set((q.reversed ? q.card.reversed : q.card.upright).keywords);
      q.choices.forEach((choice, i) => {
        if (i === q.answerIndex) return;
        if (choice.type === "card") {
          const theirs = [...choice.card.upright.keywords, ...choice.card.reversed.keywords];
          expect(theirs.some((k) => own.has(k))).toBe(false);
        }
        if (choice.type === "keywords") {
          expect(choice.keywords.some((k) => own.has(k))).toBe(false);
        }
      });
    }
  });

  it("asks nothing about reversals when they are off", () => {
    for (const { q, useReversed } of QUESTIONS) {
      if (useReversed) continue;
      expect(q.reversed).toBe(false);
      expect(q.kind).not.toBe("orientation");
      // Every keyword choice is an upright meaning.
      for (const c of q.choices) if (c.type === "keywords") expect(c.id.endsWith(":u")).toBe(true);
    }
  });

  it("asks every kind of question across many rounds", () => {
    const kinds = new Set(QUESTIONS.map(({ q }) => q.kind));
    expect([...kinds].sort()).toEqual(["attribute", "card-to-keywords", "keywords-to-card", "orientation"]);
  });

  it("offers a Major's numerals near its own, the Fool's included", () => {
    const fool = getCard("maior-00-louco")!;
    const foolQuestions = QUESTIONS.filter(({ q }) => q.kind === "attribute" && q.card.id === fool.id);
    expect(foolQuestions.length).toBeGreaterThan(0);
    for (const { q } of QUESTIONS) {
      if (q.kind !== "attribute" || q.card.suit) continue;
      for (const c of q.choices) expect(Math.abs(Number(c.id) - q.card.number)).toBeLessThanOrEqual(5);
    }
  });
});

describe("quiz scoring", () => {
  it("adds a bonus for each right answer in a run, up to the cap", () => {
    expect(pointsFor(0)).toBe(BASE_POINTS);
    expect(pointsFor(1)).toBe(BASE_POINTS + 2);
    expect(pointsFor(5)).toBe(BASE_POINTS + MAX_BONUS);
    expect(pointsFor(50)).toBe(BASE_POINTS + MAX_BONUS);
  });

  it("keeps the run and the best run, and a wrong answer ends the run", () => {
    let score = EMPTY_SCORE;
    for (const correct of [true, true, true, false, true]) score = scoreAnswer(score, correct);
    expect(score).toEqual({ points: 10 + 12 + 14 + 10, correct: 4, streak: 1, bestStreak: 3 });
  });

  it("scores a perfect round at the maximum", () => {
    let score = EMPTY_SCORE;
    for (let i = 0; i < 22; i++) score = scoreAnswer(score, true);
    expect(score.points).toBe(maxPoints(22));
    expect(maxPoints(0)).toBe(0);
  });

  it("ranks by the share of the maximum", () => {
    expect(rankFor(0, 100)).toBe("Aprendiz");
    expect(rankFor(39, 100)).toBe("Aprendiz");
    expect(rankFor(40, 100)).toBe("Iniciado");
    expect(rankFor(65, 100)).toBe("Adepto");
    expect(rankFor(89, 100)).toBe("Adepto");
    expect(rankFor(90, 100)).toBe("Mestre do Arcano");
    expect(rankFor(0, 0)).toBe("Aprendiz");
  });
});

describe("fitting cards to the desk", () => {
  it("reads a deck's aspect ratio, with a fallback", () => {
    expect(aspectValue("3 / 5")).toBeCloseTo(0.6);
    expect(aspectValue("19 / 32")).toBeCloseTo(19 / 32);
    expect(aspectValue("nonsense")).toBeCloseTo(19 / 32);
  });

  it("lays four cards in one row when the box is wide, two by two when it is tall", () => {
    const opts = { count: 4, aspect: 0.6, gap: 10, below: 0 };
    expect(fitCards(800, 200, opts).cols).toBe(4);
    expect(fitCards(300, 800, opts).cols).toBe(2);
  });

  it("keeps cards inside the box, under their cap, and never negative", () => {
    const opts = { count: 4, aspect: 0.6, gap: 16, below: 28, maxWidth: 210 };
    for (const [w, h] of [[296, 150], [700, 500], [1200, 900], [100, 20]]) {
      const { cols, width } = fitCards(w, h, opts);
      const rows = Math.ceil(4 / cols);
      expect(width).toBeGreaterThanOrEqual(0);
      expect(width).toBeLessThanOrEqual(210);
      expect(cols * width + (cols - 1) * 16).toBeLessThanOrEqual(w);
      if (width > 0) expect(rows * (width / 0.6 + 28) + (rows - 1) * 16).toBeLessThanOrEqual(h + 1);
    }
  });
});
