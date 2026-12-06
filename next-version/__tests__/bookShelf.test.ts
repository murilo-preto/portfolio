/**
 * The bookshelf page's filtering, sorting, grouping and counting
 * (components/books/shelf.ts).
 */
import { describe, expect, it } from "vitest";
import { shelfItems, type ShelfItem } from "@/components/books/series";
import {
  groupItemsByYear,
  matchesQuery,
  shelfMatcher,
  shelfStats,
  sortBooks,
} from "@/components/books/shelf";
import type { Book } from "@/lib/types";

function book(id: number, fields: Partial<Book> = {}): Book {
  return {
    id,
    title: `Book ${id}`,
    authors: null,
    published_year: null,
    isbn: null,
    pages: null,
    ol_work_key: null,
    cover_id: null,
    google_cover_id: null,
    calibre_id: null,
    cover_checked: false,
    cover_upload: null,
    status: "read",
    started_on: null,
    finished_on: null,
    ...fields,
  };
}

describe("matchesQuery", () => {
  const b = book(1, { title: "Blackflame (Cradle, #3)", authors: "Will Wight" });

  it("matches title, author and series, ignoring case", () => {
    expect(matchesQuery(b, "blackFLAME")).toBe(true);
    expect(matchesQuery(b, "wight")).toBe(true);
    expect(matchesQuery(b, "cradle")).toBe(true);
  });

  it("needs every word, in any field", () => {
    expect(matchesQuery(b, "cradle will")).toBe(true);
    expect(matchesQuery(b, "cradle tolkien")).toBe(false);
  });

  it("ignores accents", () => {
    expect(matchesQuery(book(2, { title: "Memórias Póstumas" }), "memorias postumas")).toBe(true);
    expect(matchesQuery(book(3, { title: "Cafe" }), "café")).toBe(true);
  });

  it("lets an empty query through", () => {
    expect(matchesQuery(b, "  ")).toBe(true);
  });
});

describe("sortBooks", () => {
  const books = [
    book(1, { title: "The Hobbit", authors: "J.R.R. Tolkien" }),
    book(2, { title: "Anathem", authors: "Neal Stephenson" }),
    book(3, { title: "Book 10", authors: null }),
    book(4, { title: "Book 9", authors: "Ann Leckie" }),
  ];
  const ids = (list: Book[]) => list.map((b) => b.id);

  it("keeps the server's order for recent", () => {
    expect(sortBooks(books, "recent")).toBe(books);
  });

  it("sorts titles without a leading article, numbers naturally", () => {
    expect(ids(sortBooks(books, "title"))).toEqual([2, 4, 3, 1]);
  });

  it("sorts by first author, authorless books last", () => {
    expect(ids(sortBooks(books, "author"))).toEqual([4, 1, 2, 3]);
  });

  it("sorts by publication year, newest first, then title, yearless last", () => {
    const dated = [
      book(1, { title: "Dune", published_year: 1965 }),
      book(2, { title: "Zed" }),
      book(3, { title: "Piranesi", published_year: 2020 }),
      book(4, { title: "Anathem", published_year: 2020 }),
    ];
    expect(ids(sortBooks(dated, "year"))).toEqual([4, 3, 1, 2]);
  });

  it("does not reorder the input", () => {
    sortBooks(books, "title");
    expect(ids(books)).toEqual([1, 2, 3, 4]);
  });
});

describe("groupItemsByYear", () => {
  const ids = (items: ShelfItem[]) =>
    items.map((i) => (i.kind === "book" ? i.book.id : i.key));

  it("groups by finish year, newest first, undated last", () => {
    const groups = groupItemsByYear(
      shelfItems([
        book(1, { finished_on: "2024-03-01" }),
        book(2),
        book(3, { finished_on: "2026-01-09" }),
        book(4, { finished_on: "2024-11-30" }),
      ]),
    );
    expect(groups.map((g) => [g.year, ids(g.items), g.count])).toEqual([
      [2026, [3], 1],
      [2024, [1, 4], 2],
      [null, [2], 1],
    ]);
  });

  it("keeps a series whole, under the year of its latest book", () => {
    const groups = groupItemsByYear(
      shelfItems([
        book(1, { title: "Soulsmith (Cradle, #2)", finished_on: "2026-02-01" }),
        book(2, { title: "Piranesi", finished_on: "2025-06-01" }),
        book(3, { title: "Unsouled (Cradle, #1)", finished_on: "2025-01-01" }),
      ]),
    );
    expect(groups.map((g) => [g.year, ids(g.items), g.count])).toEqual([
      [2026, ["cradle"], 2],
      [2025, [2], 1],
    ]);
  });

  it("by publication, keeps a series whole under the year it began", () => {
    const groups = groupItemsByYear(
      shelfItems([
        book(1, { title: "Soulsmith (Cradle, #2)", published_year: 2017 }),
        book(2, { title: "Piranesi", published_year: 2020 }),
        book(3, { title: "Unsouled (Cradle, #1)", published_year: 2016 }),
        book(4, { title: "Zed" }),
      ]),
      "published",
    );
    expect(groups.map((g) => [g.year, ids(g.items), g.count])).toEqual([
      [2020, [2], 1],
      [2016, ["cradle"], 2],
      [null, [4], 1],
    ]);
  });
});

describe("shelfStats", () => {
  it("counts this year's reading and the open shelves", () => {
    expect(
      shelfStats(
        [
          book(1, { finished_on: "2026-02-01", pages: 300 }),
          book(2, { finished_on: "2026-05-01" }),
          book(3, { finished_on: "2025-12-31", pages: 999 }),
          book(4, { status: "reading" }),
          book(5, { status: "want" }),
          book(6, { status: "want" }),
        ],
        2026,
      ),
    ).toEqual({ readThisYear: 2, pagesThisYear: 300, reading: 1, want: 2 });
  });
});

describe("shelfMatcher", () => {
  const onShelf = shelfMatcher([
    book(1, { title: "Dune", authors: "Frank Herbert", ol_work_key: "OL893415W" }),
    book(2, { title: "Blackflame (Cradle, #3)", authors: "Will Wight" }),
  ]);
  const hit = (title: string, authors: string | null, ol_work_key: string | null = null) => ({
    title,
    authors,
    ol_work_key,
    published_year: null,
    isbn: null,
    pages: null,
    cover_id: null,
    google_cover_id: null,
    calibre_id: null,
  });

  it("knows a work by its Open Library key", () => {
    expect(onShelf(hit("Dune (40th anniversary)", null, "OL893415W"))).toBe(true);
  });

  it("knows a book by title and first author, series suffix aside", () => {
    expect(onShelf(hit("Blackflame", "Will Wight"))).toBe(true);
    expect(onShelf(hit("dune", "Frank Herbert, Someone Else"))).toBe(true);
  });

  it("does not match another author's book of the same name", () => {
    expect(onShelf(hit("Dune", "Someone Else"))).toBe(false);
  });

  it("knows a book from the Calibre library by its Calibre id", () => {
    const withCalibre = shelfMatcher([book(3, { title: "Mage Errant", calibre_id: 146 })]);
    expect(withCalibre({ ...hit("A retitled edition", "Someone"), calibre_id: 146 })).toBe(true);
    expect(withCalibre({ ...hit("A retitled edition", "Someone"), calibre_id: 147 })).toBe(false);
  });
});
