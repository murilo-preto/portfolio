import type { Book, BookSearchResult } from "@/lib/types";
import { seriesOf, type ShelfItem } from "./series";

// Filtering, sorting, grouping and counting for the bookshelf page. Pure, so
// the shelf's arithmetic is unit-tested apart from the page that shows it.

export type ShelfSort = "recent" | "title" | "author" | "year";

export const SORT_LABELS: Record<ShelfSort, string> = {
  recent: "Recent",
  title: "Title",
  author: "Author",
  year: "Year",
};

/** Case- and accent-folded, so "café" finds "Cafe". */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .trim();
}

/** Whether a book answers the shelf filter: title, authors or series name. */
export function matchesQuery(book: Book, query: string): boolean {
  const q = fold(query);
  if (!q) return true;
  const haystack = [book.title, book.authors ?? "", seriesOf(book.title)?.name ?? ""]
    .map(fold)
    .join("\n");
  return q.split(/\s+/).every((word) => haystack.includes(word));
}

function firstAuthor(book: Book): string {
  return fold(book.authors?.split(",")[0] ?? "");
}

/** The title a reader files a book under: no series suffix, no leading article. */
function sortTitle(book: Book): string {
  const title = seriesOf(book.title)?.bookTitle ?? book.title;
  return fold(title).replace(/^(the|a|an)\s+/, "");
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * The books in the chosen order. "recent" is the order Flask sends: finished
 * newest first, then the newest added. "year" is by publication, newest
 * first, then title. Books without an author or a year sort last.
 */
export function sortBooks(books: Book[], sort: ShelfSort): Book[] {
  if (sort === "recent") return books;
  const sorted = [...books];
  if (sort === "title") {
    sorted.sort((a, b) => collator.compare(sortTitle(a), sortTitle(b)));
  } else if (sort === "year") {
    sorted.sort(
      (a, b) =>
        (b.published_year ?? -Infinity) - (a.published_year ?? -Infinity) ||
        collator.compare(sortTitle(a), sortTitle(b)),
    );
  } else {
    sorted.sort((a, b) => {
      const [x, y] = [firstAuthor(a), firstAuthor(b)];
      if (!x !== !y) return x ? -1 : 1;
      return collator.compare(x, y) || collator.compare(sortTitle(a), sortTitle(b));
    });
  }
  return sorted;
}

export interface YearGroup {
  /** The group's year; null for books without one. */
  year: number | null;
  items: ShelfItem[];
  /** Books in the group, counting each book of a series. */
  count: number;
}

/** Which year a shelf is grouped by. */
export type YearKind = "finished" | "published";

function yearOf(book: Book, kind: YearKind): number | null {
  if (kind === "published") return book.published_year;
  return book.finished_on ? Number(book.finished_on.slice(0, 4)) : null;
}

/**
 * Shelf items by year, newest year first, those without one last. A series
 * stays whole rather than splitting into a stack per year: by finish, under
 * the year its latest book was finished; by publication, under the year it
 * began. Items keep their given order.
 */
export function groupItemsByYear(items: ShelfItem[], kind: YearKind = "finished"): YearGroup[] {
  const byYear = new Map<number | null, YearGroup>();
  for (const item of items) {
    const books = item.kind === "book" ? [item.book] : item.books;
    const years = books.map((b) => yearOf(b, kind)).filter((y): y is number => y != null);
    const pick = kind === "finished" ? Math.max : Math.min;
    const year = years.length ? pick(...years) : null;
    const group = byYear.get(year) ?? { year, items: [], count: 0 };
    group.items.push(item);
    group.count += books.length;
    byYear.set(year, group);
  }
  return [...byYear.values()].sort((a, b) =>
    a.year == null ? 1 : b.year == null ? -1 : b.year - a.year,
  );
}

export interface ShelfStats {
  readThisYear: number;
  pagesThisYear: number;
  reading: number;
  want: number;
}

export function shelfStats(books: Book[], year: number): ShelfStats {
  const prefix = `${year}-`;
  const stats: ShelfStats = { readThisYear: 0, pagesThisYear: 0, reading: 0, want: 0 };
  for (const book of books) {
    if (book.status === "reading") stats.reading += 1;
    else if (book.status === "want") stats.want += 1;
    else if (book.finished_on?.startsWith(prefix)) {
      stats.readThisYear += 1;
      stats.pagesThisYear += book.pages ?? 0;
    }
  }
  return stats;
}

function titleAuthorKey(title: string, authors: string | null): string {
  const author = fold(authors?.split(",")[0] ?? "");
  return `${fold(seriesOf(title)?.bookTitle ?? title)}|${author}`;
}

/**
 * A matcher for search results already on the shelf: the same Calibre book,
 * the same Open Library work, or the same title by the same first author.
 */
export function shelfMatcher(books: Book[]): (result: BookSearchResult) => boolean {
  const calibre = new Set(books.map((b) => b.calibre_id).filter((id) => id != null));
  const works = new Set(books.map((b) => b.ol_work_key).filter(Boolean));
  const titles = new Set(books.map((b) => titleAuthorKey(b.title, b.authors)));
  return (result) =>
    (result.calibre_id != null && calibre.has(result.calibre_id)) ||
    (result.ol_work_key != null && works.has(result.ol_work_key)) ||
    titles.has(titleAuthorKey(result.title, result.authors));
}
