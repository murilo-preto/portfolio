import { describe, expect, it } from "vitest";
import {
  DECK,
  SUIT_ELEMENT,
  cardNumeral,
  filterCards,
  getCard,
  librarySections,
  normalizeSearch,
  numerologicalReduction,
  siblingCards,
  toRoman,
} from "@/lib/tarot/deck";
import { draw, shuffle } from "@/lib/tarot/draw";
import { LAYOUTS, getLayout } from "@/lib/tarot/layouts";
import { DECKS, DEFAULT_DECK, cardImageUrl, getDeck, isDeckId } from "@/lib/tarot/decks";
import { existsSync } from "node:fs";
import path from "node:path";

/** Deterministic PRNG (mulberry32), so a shuffle can be pinned. */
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

describe("deck", () => {
  it("holds 78 cards with unique ids", () => {
    expect(DECK).toHaveLength(78);
    expect(new Set(DECK.map((c) => c.id)).size).toBe(78);
  });

  it("has 22 Majors numbered 0–21 in order", () => {
    const majors = DECK.filter((c) => c.arcana === "major");
    expect(majors.map((c) => c.number)).toEqual(Array.from({ length: 22 }, (_, i) => i));
    for (const c of majors) {
      expect(c.suit).toBeUndefined();
      expect(c.id).toMatch(new RegExp(`^maior-${String(c.number).padStart(2, "0")}-`));
    }
  });

  it("follows Rider-Waite-Smith: Força is VIII and Justiça XI", () => {
    expect(getCard("maior-08-forca")?.name).toBe("A Força");
    expect(getCard("maior-11-justica")?.name).toBe("A Justiça");
  });

  it("has 14 cards per suit, with the suit's element and rank", () => {
    const elements = { cups: "water", swords: "air", wands: "fire", pentacles: "earth" } as const;
    for (const [suit, element] of Object.entries(elements)) {
      const cards = DECK.filter((c) => c.suit === suit);
      expect(cards.map((c) => c.number)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
      for (const c of cards) {
        expect(c.arcana).toBe("minor");
        expect(c.element).toBe(element);
        expect(c.rank).toBe(c.number > 10 ? "court" : "pip");
      }
    }
  });

  it("gives every orientation 3–5 keywords and 1–2 paragraphs", () => {
    for (const c of DECK) {
      for (const o of [c.upright, c.reversed]) {
        expect(o.keywords.length, c.id).toBeGreaterThanOrEqual(3);
        expect(o.keywords.length, c.id).toBeLessThanOrEqual(5);
        expect(o.meaning.length, c.id).toBeGreaterThanOrEqual(1);
        expect(o.meaning.length, c.id).toBeLessThanOrEqual(2);
        for (const p of o.meaning) expect(p.trim().length, c.id).toBeGreaterThan(40);
      }
    }
  });

  it("writes Majors in Roman numerals and court cards by title", () => {
    expect(toRoman(0)).toBe("0");
    expect(toRoman(4)).toBe("IV");
    expect(toRoman(9)).toBe("IX");
    expect(toRoman(14)).toBe("XIV");
    expect(toRoman(19)).toBe("XIX");
    expect(toRoman(21)).toBe("XXI");
    expect(cardNumeral(getCard("maior-09-eremita")!)).toBe("IX");
    expect(cardNumeral(getCard("copas-01-as")!)).toBe("Ás");
    expect(cardNumeral(getCard("copas-03-tres")!)).toBe("3");
    expect(cardNumeral(getCard("ouros-13-rainha")!)).toBe("Rainha");
  });
});

describe("library filter", () => {
  it("filters by arcana and suit", () => {
    expect(filterCards(DECK, "all", "")).toHaveLength(78);
    expect(filterCards(DECK, "major", "")).toHaveLength(22);
    expect(filterCards(DECK, "swords", "")).toHaveLength(14);
  });

  it("searches names ignoring case and accents", () => {
    expect(normalizeSearch("  Três de COPAS ")).toBe("tres de copas");
    expect(filterCards(DECK, "all", "tres de copas").map((c) => c.id)).toEqual(["copas-03-tres"]);
    expect(filterCards(DECK, "all", "temperanca").map((c) => c.id)).toEqual(["maior-14-temperanca"]);
    expect(filterCards(DECK, "cups", "espadas")).toHaveLength(0);
  });
});

describe("library sections", () => {
  it("shelves the whole deck as the Majors then the four suits", () => {
    const sections = librarySections(DECK);
    expect(sections.map((s) => s.key)).toEqual(["major", "cups", "swords", "wands", "pentacles"]);
    expect(sections.map((s) => s.cards.length)).toEqual([22, 14, 14, 14, 14]);
    expect(sections[0].element).toBeUndefined();
    expect(sections.flatMap((s) => s.cards)).toEqual(DECK);
  });

  it("gives each suit the element its cards carry", () => {
    for (const section of librarySections(DECK).slice(1)) {
      for (const card of section.cards) expect(card.element).toBe(section.element);
      expect(section.element).toBe(SUIT_ELEMENT[section.key as keyof typeof SUIT_ELEMENT]);
    }
  });

  it("leaves out the shelves a filter or search found nothing on", () => {
    expect(librarySections(filterCards(DECK, "swords", "")).map((s) => s.key)).toEqual(["swords"]);
    expect(librarySections(filterCards(DECK, "all", "rainha")).map((s) => s.key)).toEqual([
      "cups",
      "swords",
      "wands",
      "pentacles",
    ]);
    expect(librarySections([])).toEqual([]);
  });
});

describe("sibling cards", () => {
  const ids = (id: string) => siblingCards(getCard(id)!).map((c) => c.id);

  it("reduces numbers to one digit", () => {
    expect([0, 1, 9, 10, 13, 19, 21].map(numerologicalReduction)).toEqual([0, 1, 9, 1, 4, 1, 3]);
  });

  it("gives a Minor the same card in the other three suits", () => {
    expect(ids("copas-03-tres")).toEqual(["espadas-03-tres", "paus-03-tres", "ouros-03-tres"]);
    const queens = siblingCards(getCard("ouros-13-rainha")!);
    expect(queens.map((c) => c.suit)).toEqual(["cups", "swords", "wands"]);
    expect(queens.every((c) => c.number === 13)).toBe(true);
  });

  it("gives a Major the other Majors of its reduction", () => {
    expect(siblingCards(getCard(DECK[1].id)!).map((c) => c.number)).toEqual([10, 19]);
    expect(siblingCards(DECK.find((c) => c.arcana === "major" && c.number === 13)!).map((c) => c.number)).toEqual([4]);
    expect(siblingCards(DECK.find((c) => c.arcana === "major" && c.number === 9)!).map((c) => c.number)).toEqual([18]);
  });

  it("gives the Fool none", () => {
    expect(siblingCards(DECK[0])).toEqual([]);
  });
});

describe("layouts", () => {
  it("offers 1 card and three 3-card themes, Tempo among them", () => {
    expect(getLayout("uma-carta")?.positions).toHaveLength(1);
    expect(getLayout("tempo")?.positions.map((p) => p.name)).toEqual(["Passado", "Presente", "Futuro"]);
    expect(LAYOUTS.filter((l) => l.positions.length === 3)).toHaveLength(3);
  });

  it("places every position on a free grid cell, with a hint", () => {
    for (const layout of LAYOUTS) {
      const cells = layout.positions.map((p) => `${p.row}:${p.col}`);
      expect(new Set(cells).size, layout.id).toBe(cells.length);
      for (const p of layout.positions) {
        expect(p.row).toBeGreaterThanOrEqual(1);
        expect(p.col).toBeGreaterThanOrEqual(1);
        expect(p.hint.length).toBeGreaterThan(0);
      }
    }
  });
});

describe("draw", () => {
  it("shuffles without losing or duplicating cards", () => {
    const shuffled = shuffle(DECK, seeded(1));
    expect(shuffled).toHaveLength(78);
    expect(new Set(shuffled.map((c) => c.id)).size).toBe(78);
    expect(shuffled.map((c) => c.id)).not.toEqual(DECK.map((c) => c.id));
  });

  it("draws without repeating", () => {
    for (let seed = 0; seed < 50; seed++) {
      const ids = draw(DECK, 3, true, seeded(seed)).map((d) => d.card.id);
      expect(new Set(ids).size).toBe(3);
    }
  });

  it("never reverses when reversals are off", () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(draw(DECK, 3, false, seeded(seed)).every((d) => !d.reversed)).toBe(true);
    }
  });

  it("reverses some cards when reversals are on", () => {
    const drawn = Array.from({ length: 50 }, (_, seed) => draw(DECK, 3, true, seeded(seed))).flat();
    const reversed = drawn.filter((d) => d.reversed).length;
    expect(reversed).toBeGreaterThan(30);
    expect(reversed).toBeLessThan(120);
  });

  it("refuses to draw more cards than the deck holds", () => {
    expect(() => draw(DECK, 79, true)).toThrow(RangeError);
  });
});

describe("decks", () => {
  it("has an image for every card in every illustrated deck, at both sizes", () => {
    for (const deck of DECKS.filter((d) => d.illustrated)) {
      for (const card of DECK) {
        for (const size of ["full", "thumb"] as const) {
          const file = path.join(__dirname, "..", "public", cardImageUrl(deck, card, size));
          expect(existsSync(file), file).toBe(true);
        }
      }
    }
  });

  it("credits every illustrated deck", () => {
    for (const deck of DECKS.filter((d) => d.illustrated)) {
      expect(deck.credit?.length, deck.id).toBeGreaterThan(0);
    }
  });

  it("recognises only its own deck ids", () => {
    expect(isDeckId(DEFAULT_DECK)).toBe(true);
    expect(isDeckId("marseille")).toBe(false);
    expect(isDeckId(null)).toBe(false);
    expect(getDeck("soimoi").aspect).toBe("2 / 3");
  });
});
