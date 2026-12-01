/**
 * Series detection for the bookshelf's stacks (components/books/series.ts).
 * The titles below are shapes found in a real Goodreads export.
 */
import { describe, expect, it } from "vitest";
import { seriesBooks, seriesOf, shelfItems } from "@/components/books/series";
import type { Book } from "@/lib/types";

function book(id: number, title: string): Book {
  return {
    id,
    title,
    authors: null,
    published_year: null,
    isbn: null,
    pages: null,
    ol_work_key: null,
    cover_id: null,
    google_cover_id: null,
    cover_checked: false,
    status: "read",
    started_on: null,
    finished_on: null,
  };
}

describe("seriesOf", () => {
  it.each([
    ["Blackflame (Cradle, #3)", "Cradle", 3, "Blackflame"],
    ["The Last Echo of the Lord of Bells (Mage Errant #7)", "Mage Errant", 7, "The Last Echo of the Lord of Bells"],
    ["Lordship in Illusory Demon (Against the Gods, 6)", "Against the Gods", 6, "Lordship in Illusory Demon"],
    ["Patriarch Reliance (I Shall Seal the Heavens 我欲封天 #1)", "I Shall Seal the Heavens 我欲封天", 1, "Patriarch Reliance"],
    ["Classroom of the Elite (Light Novel) Vol. 7", "Classroom of the Elite", 7, "Classroom of the Elite (Light Novel) Vol. 7"],
    ["The Great Cleric (Light Novel): Volume 6", "The Great Cleric", 6, "The Great Cleric (Light Novel): Volume 6"],
  ])("reads %s", (title, name, number, bookTitle) => {
    expect(seriesOf(title)).toMatchObject({ name, number, bookTitle });
  });

  it.each([
    "The Great Gatsby",
    "Diálogos I: Teeteto (ou Do conhecimento)",
    "Write Great Code: Volume 1: Understanding the Machine",
  ])("leaves %s standalone", (title) => {
    expect(seriesOf(title)).toBeNull();
  });

  it("files a subtitled series with its short form", () => {
    expect(seriesOf("Mushoku Tensei: Jobless Reincarnation (Light Novel) Vol. 3")?.key).toBe(
      seriesOf("無職転生 ~異世界行ったら本気だす~ 4 (Mushoku Tensei, #4)")?.key,
    );
  });

  it("ignores case and punctuation in the key", () => {
    expect(seriesOf("A (Against The Gods, #1)")?.key).toBe(
      seriesOf("B (Against the Gods, #2)")?.key,
    );
  });
});

describe("shelfItems", () => {
  it("stacks a series of two or more where its first book stood, in series order", () => {
    const items = shelfItems([
      book(1, "Soulsmith (Cradle, #2)"),
      book(2, "The Great Gatsby"),
      book(3, "Unsouled (Cradle, #1)"),
      book(4, "Elantris (Elantris, #1)"),
    ]);

    expect(items.map((i) => (i.kind === "book" ? i.book.id : i.key))).toEqual([
      "cradle",
      2,
      4,
    ]);
    const stack = items[0];
    expect(stack.kind === "series" && stack.books.map((b) => b.id)).toEqual([3, 1]);
  });

  it("leaves a lone series book as a plain book", () => {
    const items = shelfItems([book(1, "Dune (Dune, #1)")]);
    expect(items).toEqual([{ kind: "book", book: expect.objectContaining({ id: 1 }) }]);
  });
});

describe("seriesBooks", () => {
  it("gathers one series from every shelf, in series order", () => {
    const books: Book[] = [
      { ...book(1, "Soulsmith (Cradle, #2)"), status: "reading" },
      book(2, "The Great Gatsby"),
      { ...book(3, "Blackflame (Cradle, #3)"), status: "want" },
      book(4, "Unsouled (Cradle, #1)"),
    ];
    expect(seriesBooks(books, "cradle").map((b) => b.id)).toEqual([4, 1, 3]);
  });
});
