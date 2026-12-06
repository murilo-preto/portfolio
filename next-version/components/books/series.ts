import type { Book } from "@/lib/types";

// Which series a book belongs to, read off its title. Goodreads writes it as a
// parenthesized suffix, "Blackflame (Cradle, #3)"; light novels tend to end in
// "Vol. 4" or ": Volume 6" instead. There's no series column, so a title that
// follows neither shape is simply a standalone book.

export interface SeriesInfo {
  /** The series name as written, for display. */
  name: string;
  /** Grouping key: the name before any colon, case-folded, punctuation collapsed. */
  key: string;
  /** The book's place in the series, when the title gives one. */
  number: number | null;
  /** The title with the series part taken off: "Blackflame", not "… (Cradle, #3)". */
  bookTitle: string;
}

/** "(Cradle, #3)", "(Mage Errant #7)", "(Against the Gods, 6)". */
const PARENTHESIZED = /\(\s*([^()]+?)(?:,\s*#?|\s+#)\s*(\d+(?:\.\d+)?)\s*\)\s*$/;

/** "Classroom of the Elite (Light Novel) Vol. 7", "The Great Cleric (Light Novel): Volume 6". */
const VOLUME = /^(.+?)[\s:,]+(?:vol\.?|volume)\s*(\d+(?:\.\d+)?)\s*$/i;

/**
 * The grouping key. A subtitle after a colon is dropped, so "Mushoku Tensei:
 * Jobless Reincarnation (Light Novel) Vol. 3" and "… (Mushoku Tensei, #4)"
 * land in the same stack.
 */
function keyOf(name: string): string {
  return name
    .split(":")[0]
    .replace(/\(light novels?\)|light novels?/gi, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLocaleLowerCase();
}

export function seriesOf(title: string): SeriesInfo | null {
  const parenthesized = title.match(PARENTHESIZED);
  const match = parenthesized ?? title.match(VOLUME);
  if (!match) return null;
  const name = match[1].replace(/\s*\(light novels?\)\s*/gi, " ").trim();
  const key = keyOf(name);
  if (!key) return null;
  // A parenthesized series follows the title and comes off. A volume suffix
  // is the whole title, so it stays: "Volume 6" is all that tells them apart.
  const bookTitle = parenthesized
    ? title.slice(0, match.index).replace(/[\s:,]+$/, "") || title
    : title;
  return { name, key, number: Number(match[2]), bookTitle };
}

export type ShelfItem =
  | { kind: "book"; book: Book }
  | { kind: "series"; key: string; name: string; books: Book[] };

/**
 * A section's books, with every series of two or more gathered into one item.
 *
 * The stack takes the place of the series' first book in the given order, so
 * the shelf's own ordering still decides where it sits. Inside the stack the
 * books run in series order, unnumbered ones last.
 */
export function shelfItems(books: Book[]): ShelfItem[] {
  const bySeries = new Map<string, { name: string; books: Book[] }>();
  for (const book of books) {
    const series = seriesOf(book.title);
    if (!series) continue;
    const group = bySeries.get(series.key) ?? { name: series.name, books: [] };
    group.books.push(book);
    bySeries.set(series.key, group);
  }

  const items: ShelfItem[] = [];
  const placed = new Set<string>();
  for (const book of books) {
    const series = seriesOf(book.title);
    const group = series && bySeries.get(series.key);
    if (!series || !group || group.books.length < 2) {
      items.push({ kind: "book", book });
      continue;
    }
    if (placed.has(series.key)) continue;
    placed.add(series.key);
    items.push({
      kind: "series",
      key: series.key,
      name: group.name,
      books: [...group.books].sort(bySeriesNumber),
    });
  }
  return items;
}

/** Series order: by the number in the title, unnumbered books last. */
function bySeriesNumber(a: Book, b: Book): number {
  return (seriesOf(a.title)?.number ?? Infinity) - (seriesOf(b.title)?.number ?? Infinity);
}

/**
 * Every book of one series, whatever shelf it is on, in series order. The
 * shelf stacks a series per shelf; its panel shows the whole of it.
 */
export function seriesBooks(books: Book[], key: string): Book[] {
  return books.filter((b) => seriesOf(b.title)?.key === key).sort(bySeriesNumber);
}

/**
 * Every series in the library, keyed as `seriesOf` keys them, each in series
 * order: what `seriesBooks` gives, for all of them in one pass.
 */
export function seriesIndex(books: Book[]): Map<string, Book[]> {
  const index = new Map<string, Book[]>();
  for (const book of books) {
    const key = seriesOf(book.title)?.key;
    if (!key) continue;
    const group = index.get(key);
    if (group) group.push(book);
    else index.set(key, [book]);
  }
  for (const group of index.values()) group.sort(bySeriesNumber);
  return index;
}

export interface SeriesProgress {
  /** Books of the series in the library, on any shelf. */
  total: number;
  read: number;
  reading: number;
}

/**
 * How far through a series the reader is. Counts only the books in the
 * library: nothing records how long the series really is.
 */
export function seriesProgress(books: Book[]): SeriesProgress {
  let read = 0;
  let reading = 0;
  for (const book of books) {
    if (book.status === "read") read += 1;
    else if (book.status === "reading") reading += 1;
  }
  return { total: books.length, read, reading };
}
