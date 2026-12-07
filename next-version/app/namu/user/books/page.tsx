"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, MotionConfig } from "framer-motion";
import { Loader2, Search, X } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { BookCard, OpenBookContext } from "@/components/books/BookCard";
import { BookDetail } from "@/components/books/BookDetail";
import { BookForm } from "@/components/books/BookForm";
import { Cover } from "@/components/books/Cover";
import { coverKey } from "@/lib/cover-url";
import {
  EMPTY_FORM,
  SECTIONS,
  STATUS_LABELS,
  bodyFromForm,
  formFromBook,
  needsCover,
  readError,
  statusChangeBody,
  type FormValues,
} from "@/components/books/model";
import { ReadingCard } from "@/components/books/ReadingCard";
import {
  seriesBooks,
  seriesIndex,
  seriesOf,
  shelfItems,
  type ShelfItem,
} from "@/components/books/series";
import { SeriesPanel } from "@/components/books/SeriesPanel";
import { SeriesStack } from "@/components/books/SeriesStack";
import { Sheet } from "@/components/books/Sheet";
import {
  SORT_LABELS,
  groupItemsByYear,
  matchesQuery,
  shelfMatcher,
  shelfStats,
  sortBooks,
  type ShelfSort,
} from "@/components/books/shelf";
import { Toast, type ToastMessage } from "@/components/books/Toast";
import {
  GHOST_BUTTON_CLASS,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
} from "@/components/books/ui";
import type {
  Book,
  BookImportResult,
  BookSearchResponse,
  BookSearchResult,
  BookStatus,
  CoverFillResult,
} from "@/lib/types";
import { warmFetch } from "@/lib/prefetch";
import { CoverImageError, resizeCover } from "@/lib/resize-cover";

// The bookshelf keeps metadata and cover images: title, authors, dates, an Open
// Library cover id, and the images themselves, in MySQL. Search goes through
// Flask (/api/books/search), which falls back from Open Library to other
// providers, so the browser never calls any of them for it. Covers too: they
// load from the app's own routes (/api/books/<id>/covers), which fetch each
// one from covers.openlibrary.org once and keep it with the book. A user may
// upload a cover of their own from the book's panel.

/** A section longer than this many items shows only this many until expanded. */
const COLLAPSED_ITEMS = 18;

// Dense, so a single book fills the gap a two-column box set leaves at a row's end.
const GRID_CLASS =
  "grid grid-flow-row-dense grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-4 gap-y-7";

/** Typing in a field owns the keyboard shortcuts. */
function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

// ─── Adding a book ───────────────────────────────────────────────────────────

function AddBook({
  onSubmit,
  onClose,
  isShelved,
}: {
  onSubmit: (form: FormValues) => Promise<boolean>;
  onClose: () => void;
  isShelved: (result: BookSearchResult) => boolean;
}) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<BookSearchResult[] | null>(null);
  const [answer, setAnswer] = useState<Omit<BookSearchResponse, "results"> | null>(
    null,
  );
  const [searchError, setSearchError] = useState<string | null>(null);
  const [picked, setPicked] = useState<FormValues | null>(null);

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/books/search?q=${encodeURIComponent(query.trim())}`);
      if (!res.ok) {
        setResults(null);
        setSearchError(await readError(res, "Search failed"));
        return;
      }
      const data: BookSearchResponse = await res.json();
      setResults(data.results ?? []);
      setAnswer({ source: data.source ?? null, close_matches: !!data.close_matches });
    } catch {
      setResults(null);
      setSearchError("Search failed");
    } finally {
      setSearching(false);
    }
  }

  if (picked) {
    // The search stays behind the form, so going back finds the results as left.
    return (
      <BookForm
        initial={picked}
        submitLabel="Add to shelf"
        cancelLabel={results?.length ? "Back to results" : "Back"}
        onSubmit={onSubmit}
        onCancel={() => setPicked(null)}
      />
    );
  }

  return (
    <div className="space-y-3">
      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim"
            aria-hidden="true"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Title, author or ISBN"
            aria-label="Search for a book"
            minLength={2}
            maxLength={200}
            required
            autoFocus
            className={`${INPUT_CLASS} w-full pl-9`}
          />
        </div>
        <button type="submit" disabled={searching} className={PRIMARY_BUTTON_CLASS}>
          <span className="inline-flex items-center gap-1.5">
            {searching && <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden="true" />}
            {searching ? "Searching" : "Search"}
          </span>
        </button>
      </form>

      {searchError && (
        <p className="text-sm text-danger">
          {searchError}. You can still enter the book by hand.
        </p>
      )}

      {results && results.length === 0 && (
        <p className="text-sm text-muted">No matches found.</p>
      )}

      {results && results.length > 0 && answer?.source && (
        <p className="text-xs text-muted">
          {answer.source === "Calibre"
            ? answer.close_matches
              ? "No exact match. Closest in your Calibre library:"
              : "From your Calibre library"
            : answer.close_matches
              ? `No exact match. Closest on ${answer.source}:`
              : `From ${answer.source}`}
        </p>
      )}

      {results && results.length > 0 && (
        <ul
          className={`divide-y divide-subtle rounded-lg border border-default max-h-[50vh] overflow-y-auto transition-opacity ${
            searching ? "opacity-50" : ""
          }`}
        >
          {results.map((r, i) => {
            const shelved = isShelved(r);
            return (
              <li key={`${r.ol_work_key ?? "manual"}-${i}`}>
                <button
                  type="button"
                  onClick={() => setPicked(formFromBook(r))}
                  className="w-full flex gap-3 items-center p-2 text-left hover:bg-surface-hover transition-colors"
                >
                  <Cover cover={coverKey(r)} title={r.title} size="S" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium truncate">{r.title}</span>
                    <span className="block text-xs text-muted truncate">
                      {[r.authors, r.published_year].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {shelved && (
                    <span className="shrink-0 rounded-full border border-success-line bg-success-wash text-success px-2 py-0.5 text-[0.65rem] font-medium">
                      On your shelf
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setPicked({ ...EMPTY_FORM, title: query.trim() })}
          className={GHOST_BUTTON_CLASS}
        >
          Enter by hand
        </button>
        <button type="button" onClick={onClose} className={GHOST_BUTTON_CLASS}>
          Close
        </button>
      </div>
    </div>
  );
}

// ─── Importing from Goodreads ────────────────────────────────────────────────

function ImportGoodreads({
  onImported,
  onClose,
}: {
  onImported: (result: BookImportResult) => void;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BookImportResult | null>(null);

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/books/import/goodreads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: await file.text() }),
      });
      if (!res.ok) {
        setError(await readError(res, "Import failed"));
        return;
      }
      const data: BookImportResult = await res.json();
      setResult(data);
      onImported(data);
    } catch {
      setError("Import failed");
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    const problems = [
      ...result.failed.map((f) => ({ ...f, note: f.error })),
      ...result.skipped.map((s) => ({ ...s, note: s.reason })),
    ].sort((a, b) => a.line - b.line);
    return (
      <div className="space-y-3">
        <p className="text-sm">
          Imported <strong>{result.imported}</strong>
          {result.skipped.length > 0 && <> · skipped {result.skipped.length}</>}
          {result.failed.length > 0 && <> · {result.failed.length} could not be imported</>}
        </p>
        {problems.length > 0 && (
          <ul className="max-h-48 overflow-y-auto text-xs text-muted space-y-1 rounded-lg border border-default p-2">
            {problems.map((p) => (
              <li key={p.line}>
                <span className="font-mono text-dim">line {p.line}</span>{" "}
                {p.title || "(no title)"}: {p.note}
              </li>
            ))}
          </ul>
        )}
        <button type="button" onClick={onClose} className={GHOST_BUTTON_CLASS}>
          Done
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleImport} className="space-y-4">
      <ol className="text-sm text-muted space-y-1 list-decimal pl-5">
        <li>On Goodreads, open My Books, then Import and export.</li>
        <li>Choose Export Library and download the CSV.</li>
        <li>Upload it here.</li>
      </ol>
      <p className="text-xs text-dim">
        Titles, authors, years, ISBNs, pages, shelves and dates read come across.
        Ratings and reviews don&apos;t. Books already on your shelf are skipped.
      </p>
      <input
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="block text-sm file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border file:border-default file:bg-surface-raised file:text-sm hover:file:bg-surface-hover"
      />
      {error && <p className="text-sm text-danger">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={!file || busy} className={PRIMARY_BUTTON_CLASS}>
          <span className="inline-flex items-center gap-1.5">
            {busy && <Loader2 size={14} className="motion-safe:animate-spin" aria-hidden="true" />}
            {busy ? "Importing" : "Import"}
          </span>
        </button>
        <button type="button" onClick={onClose} className={GHOST_BUTTON_CLASS}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// ─── Header pieces ───────────────────────────────────────────────────────────

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-default bg-surface px-4 py-3">
      <p className="text-2xl font-semibold tabular-nums leading-none">
        {value.toLocaleString()}
      </p>
      <p className="text-xs text-muted mt-1.5">{label}</p>
    </div>
  );
}

function SortSwitch({ value, onChange }: { value: ShelfSort; onChange: (s: ShelfSort) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Sort by"
      className="inline-flex shrink-0 rounded-lg border border-default bg-surface-inset p-0.5"
    >
      {(Object.keys(SORT_LABELS) as ShelfSort[]).map((sort) => (
        <button
          key={sort}
          type="button"
          role="radio"
          aria-checked={value === sort}
          onClick={() => onChange(sort)}
          className={
            "px-3 py-1 rounded-md text-xs font-medium transition-colors " +
            (value === sort
              ? "bg-invert text-invert-fg shadow-sm"
              : "text-muted hover:text-primary hover:bg-surface-hover")
          }
        >
          {SORT_LABELS[sort]}
        </button>
      ))}
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

/** One run of a section's grid, under an optional year heading. */
type Group = { label: string | null; count: number; items: ShelfItem[] };

type Section = (typeof SECTIONS)[number] & {
  count: number;
  /** Reading is shown book by book, as wide cards; the rest as grouped grids. */
  books: Book[];
  groups: Group[];
  /** Items hidden by the collapse, 0 when everything shows. */
  hidden: number;
};

/** The ids of a list of shelf items, in the order they show, series opened out. */
function itemIds(items: ShelfItem[]): number[] {
  return items.flatMap((item) =>
    item.kind === "book" ? [item.book.id] : item.books.map((b) => b.id),
  );
}

/**
 * The visible shelf: the filter and sort applied, then each section grouped
 * (finished books by year, under Recent) with its series stacked, and cut to
 * COLLAPSED_ITEMS unless expanded or filtering.
 */
function useShelf(
  books: Book[],
  query: string,
  sort: ShelfSort,
  expanded: ReadonlySet<BookStatus>,
): Section[] {
  return useMemo(() => {
    const visible = sortBooks(
      books.filter((b) => matchesQuery(b, query)),
      sort,
    );
    const filtering = query.trim() !== "";
    return SECTIONS.map((section) => {
      const shelf = visible.filter((b) => b.status === section.status);
      // Series are stacked before the year split, so one spanning two years
      // stays one box set: Recent puts finished books under the year they
      // were finished, Year puts every shelf under the year of publication.
      const items = shelfItems(shelf);
      const byYear =
        sort === "year" ? "published" : section.status === "read" && sort === "recent" ? "finished" : null;
      const runs: Group[] = byYear
        ? groupItemsByYear(items, byYear).map((g) => ({
            label: g.year != null ? String(g.year) : byYear === "finished" ? "Undated" : "Year unknown",
            count: g.count,
            items: g.items,
          }))
        : [{ label: null, count: shelf.length, items }];

      let budget = filtering || expanded.has(section.status) ? Infinity : COLLAPSED_ITEMS;
      let hidden = 0;
      const groups: Group[] = [];
      for (const run of runs) {
        const shown = run.items.slice(0, Math.max(0, budget));
        budget -= shown.length;
        hidden += run.items.length - shown.length;
        if (shown.length > 0) groups.push({ ...run, items: shown });
      }
      return { ...section, count: shelf.length, books: shelf, groups, hidden };
    }).filter((section) => section.count > 0);
  }, [books, query, sort, expanded]);
}

export default function BooksPage() {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [covers, setCovers] = useState<{ checked: number; found: number; total: number } | null>(
    null,
  );
  const stopCovers = useRef(false);
  const [deleting, setDeleting] = useState<Book | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ShelfSort>("recent");
  const [expanded, setExpanded] = useState<ReadonlySet<BookStatus>>(new Set());
  const filterRef = useRef<HTMLInputElement>(null);
  // The open panels: a series (the stack's key) and, over it, one book, with
  // the list it was opened from for stepping with ← and →.
  const [seriesKey, setSeriesKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ id: number; editing: boolean; list: number[] } | null>(
    null,
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const sections = useShelf(books, query, sort, expanded);
  const stats = useMemo(() => shelfStats(books, new Date().getFullYear()), [books]);
  const isShelved = useMemo(() => shelfMatcher(books), [books]);

  /** Every visible book in the order the page shows them. */
  const shelfOrder = useMemo(
    () =>
      sections.flatMap((section) =>
        section.status === "reading"
          ? section.books.map((b) => b.id)
          : section.groups.flatMap((g) => itemIds(g.items)),
      ),
    [sections],
  );

  // Each series' books from every shelf, unfiltered: a tile's progress bar
  // counts the whole series though the tile holds one shelf's books.
  const allSeries = useMemo(() => seriesIndex(books), [books]);

  // The panel shows the whole series, from every shelf and past the filter,
  // though the tile that opened it holds only one shelf's books.
  const openSeries = useMemo(() => {
    if (!seriesKey) return null;
    const all = seriesBooks(books, seriesKey);
    if (all.length === 0) return null;
    return { name: seriesOf(all[0].title)?.name ?? "", books: all };
  }, [books, seriesKey]);
  const detailBook = detail ? (books.find((b) => b.id === detail.id) ?? null) : null;
  const detailIndex = detail ? detail.list.indexOf(detail.id) : -1;
  const anySheetOpen = adding || importing || openSeries !== null || detail !== null;

  function report(kind: ToastMessage["kind"], text: string) {
    setToast({ kind, text, id: Date.now() });
  }

  const load = useCallback(async () => {
    try {
      const res = await warmFetch("/api/books");
      if (!res.ok) throw new Error(await readError(res, "Failed to load books"));
      setBooks((await res.json()).books ?? []);
    } catch (err) {
      report("error", err instanceof Error ? err.message : "Failed to load books");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  // "/" jumps to the shelf filter, as on most sites with one search box.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "/" || anySheetOpen || isTyping(e.target)) return;
      if (!filterRef.current) return;
      e.preventDefault();
      filterRef.current.focus();
      filterRef.current.select();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [anySheetOpen]);

  async function send(
    url: string,
    method: "POST" | "PATCH" | "DELETE",
    body: unknown,
    fallback: string,
  ): Promise<boolean> {
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (!res.ok) {
        report("error", await readError(res, fallback));
        return false;
      }
      return true;
    } catch {
      report("error", fallback);
      return false;
    }
  }

  async function handleCreate(form: FormValues) {
    const ok = await send("/api/books", "POST", bodyFromForm(form), "Failed to add book");
    if (ok) {
      setAdding(false);
      report("success", `Added “${form.title.trim()}”.`);
      await load();
    }
    return ok;
  }

  async function handleSave(book: Book, form: FormValues) {
    const ok = await send(`/api/books/${book.id}`, "PATCH", bodyFromForm(form), "Failed to save book");
    if (ok) {
      setDetail((d) => d && { ...d, id: book.id, editing: false });
      report("success", `Saved “${form.title.trim()}”.`);
      await load();
    }
    return ok;
  }

  async function handleStatus(book: Book, next: BookStatus) {
    setBusyId(book.id);
    const ok = await send(
      `/api/books/${book.id}`,
      "PATCH",
      statusChangeBody(book, next),
      "Failed to move book",
    );
    if (ok) {
      report("success", `Moved “${book.title}” to ${STATUS_LABELS[next]}.`);
      await load();
    }
    setBusyId(null);
  }

  /**
   * Asks Flask for covers a batch at a time until none are left. Flask marks
   * each book it looked up, so stopping and starting again picks up where it
   * left off. The pause between batches keeps Open Library's load polite.
   */
  async function fillCovers() {
    stopCovers.current = false;
    let checked = 0;
    let found = 0;
    setCovers({ checked, found, total: books.filter(needsCover).length });
    while (!stopCovers.current) {
      let data: CoverFillResult;
      try {
        const res = await fetch("/api/books/covers/fill", { method: "POST" });
        if (!res.ok) {
          report("error", await readError(res, "Cover lookup failed"));
          setCovers(null);
          return;
        }
        data = await res.json();
      } catch {
        report("error", "Cover lookup failed");
        setCovers(null);
        return;
      }
      checked += data.checked;
      found += data.found;
      setCovers({ checked, found, total: checked + data.remaining });
      await load();
      if (data.remaining === 0 || data.checked === 0) break;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    setCovers(null);
    report(
      "success",
      `Found covers for ${found} of ${checked} books.` +
        (stopCovers.current ? " Stopped; you can resume later." : ""),
    );
  }

  async function handleImported(result: BookImportResult) {
    await load();
    if (result.imported > 0) void fillCovers();
  }

  async function handleDelete() {
    const book = deleting;
    setDeleting(null);
    if (!book) return;
    setBusyId(book.id);
    const ok = await send(`/api/books/${book.id}`, "DELETE", undefined, "Failed to remove book");
    if (ok) {
      if (detail?.id === book.id) setDetail(null);
      report("success", `Removed “${book.title}”.`);
      await load();
    }
    setBusyId(null);
  }

  /** Puts the book Flask sent back in place of the one on the shelf. */
  function replaceBook(updated: Book) {
    setBooks((all) => all.map((b) => (b.id === updated.id ? updated : b)));
  }

  /**
   * Resizes the chosen image in the browser (lib/resize-cover.ts), then sends
   * it. The returned book carries the new upload version, so its cover URL
   * changes and every view of it shows the new image.
   */
  async function handleUploadCover(book: Book, file: File) {
    setBusyId(book.id);
    try {
      const jpeg = await resizeCover(file);
      const res = await fetch(`/api/books/${book.id}/cover`, {
        method: "PUT",
        headers: { "Content-Type": "image/jpeg" },
        body: jpeg,
      });
      if (!res.ok) {
        report("error", await readError(res, "Failed to upload cover"));
        return;
      }
      replaceBook((await res.json()).book);
      report("success", `New cover for “${book.title}”.`);
    } catch (err) {
      report("error", err instanceof CoverImageError ? err.message : "Failed to upload cover");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRemoveUpload(book: Book) {
    setBusyId(book.id);
    try {
      const res = await fetch(`/api/books/${book.id}/cover`, { method: "DELETE" });
      if (!res.ok) {
        report("error", await readError(res, "Failed to remove cover"));
        return;
      }
      replaceBook((await res.json()).book);
      report("success", `Removed the uploaded cover of “${book.title}”.`);
    } catch {
      report("error", "Failed to remove cover");
    } finally {
      setBusyId(null);
    }
  }

  function openBook(id: number, list: number[]) {
    setDetail({ id, editing: false, list });
  }

  /** Steps the open book by `delta` through its list, when there is one there. */
  function stepper(delta: -1 | 1): (() => void) | null {
    if (!detail || deleting || detailIndex < 0) return null;
    const id = detail.list[detailIndex + delta];
    return id == null ? null : () => setDetail({ id, editing: false, list: detail.list });
  }

  function toggleExpanded(status: BookStatus) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(status)) next.delete(status);
      else next.add(status);
      return next;
    });
  }

  const missingCovers = books.filter(needsCover).length;
  const year = new Date().getFullYear();
  const filtering = query.trim() !== "";

  return (
    <MotionConfig reducedMotion="user">
      <OpenBookContext.Provider value={detail?.id ?? null}>
      <LayoutGroup>
        <main className="flex-1 px-4 py-6 md:px-6 md:py-8 max-w-5xl mx-auto space-y-8 text-primary">
          <header className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl md:text-3xl font-bold">Bookshelf</h1>
                <p className="text-sm text-muted mt-1">
                  Only the details are kept, never the books.
                </p>
              </div>
              <div className="flex gap-2 flex-wrap items-center">
                {!covers && missingCovers > 0 && (
                  <button onClick={() => void fillCovers()} className={GHOST_BUTTON_CLASS}>
                    Find covers ({missingCovers})
                  </button>
                )}
                <button
                  onClick={() => setImporting(true)}
                  aria-label="Import from Goodreads"
                  className={GHOST_BUTTON_CLASS}
                >
                  Import<span className="hidden sm:inline"> from Goodreads</span>
                </button>
                <button onClick={() => setAdding(true)} className={PRIMARY_BUTTON_CLASS}>
                  Add a book
                </button>
              </div>
            </div>

            {covers && (
              <div className="flex items-center gap-3 text-xs text-muted">
                <div
                  className="flex-1 h-1.5 rounded-full bg-surface-hover overflow-hidden"
                  role="progressbar"
                  aria-label="Finding covers"
                  aria-valuemin={0}
                  aria-valuemax={covers.total}
                  aria-valuenow={covers.checked}
                >
                  <div
                    className="h-full rounded-full bg-invert transition-[width] duration-500"
                    style={{
                      width: `${covers.total ? (covers.checked / covers.total) * 100 : 0}%`,
                    }}
                  />
                </div>
                <span className="tabular-nums shrink-0">
                  {covers.checked}/{covers.total} checked · {covers.found} found
                </span>
                <button
                  onClick={() => {
                    stopCovers.current = true;
                  }}
                  className={GHOST_BUTTON_CLASS}
                >
                  Stop
                </button>
              </div>
            )}

            {!loading && books.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Stat label={`Read in ${year}`} value={stats.readThisYear} />
                <Stat label={`Pages in ${year}`} value={stats.pagesThisYear} />
                <Stat label="Reading now" value={stats.reading} />
                <Stat label="Want to read" value={stats.want} />
              </div>
            )}

            {!loading && books.length > 0 && (
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[12rem]">
                  <Search
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim"
                    aria-hidden="true"
                  />
                  <input
                    ref={filterRef}
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape" && query) {
                        e.preventDefault();
                        setQuery("");
                      }
                    }}
                    placeholder="Filter by title, author or series"
                    aria-label="Filter the shelf"
                    className={`${INPUT_CLASS} w-full pl-9 pr-14 [&::-webkit-search-cancel-button]:hidden`}
                  />
                  {query ? (
                    <button
                      onClick={() => setQuery("")}
                      aria-label="Clear filter"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted hover:text-primary hover:bg-surface-hover"
                    >
                      <X size={14} />
                    </button>
                  ) : (
                    <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 hidden sm:block rounded border border-default px-1.5 text-[0.65rem] text-dim font-mono">
                      /
                    </kbd>
                  )}
                </div>
                <SortSwitch value={sort} onChange={setSort} />
              </div>
            )}
          </header>

          {loading ? (
            <ul className={GRID_CLASS} aria-label="Loading">
              {Array.from({ length: 12 }, (_, i) => (
                <li key={i} className="space-y-2">
                  <div className="aspect-[2/3] rounded-md bg-surface-hover motion-safe:animate-pulse" />
                  <div className="h-3 w-4/5 rounded bg-surface-hover motion-safe:animate-pulse" />
                  <div className="h-2.5 w-1/2 rounded bg-surface-hover motion-safe:animate-pulse" />
                </li>
              ))}
            </ul>
          ) : books.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 rounded-xl border-2 border-dashed border-default text-center">
              <p className="font-medium">Your shelf is empty</p>
              <p className="text-sm text-muted max-w-sm">
                Add what you&apos;ve read, are reading and want to read, or bring your whole
                library over from Goodreads.
              </p>
              <div className="flex gap-2 mt-1">
                <button onClick={() => setAdding(true)} className={PRIMARY_BUTTON_CLASS}>
                  Add a book
                </button>
                <button onClick={() => setImporting(true)} className={GHOST_BUTTON_CLASS}>
                  Import from Goodreads
                </button>
              </div>
            </div>
          ) : sections.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <p className="text-sm text-muted">No books match “{query.trim()}”.</p>
              <button onClick={() => setQuery("")} className={GHOST_BUTTON_CLASS}>
                Clear filter
              </button>
            </div>
          ) : (
            sections.map((section) => (
              <section key={section.status} className="space-y-4" aria-labelledby={`shelf-${section.status}`}>
                <h2 id={`shelf-${section.status}`} className="flex items-baseline gap-2 border-b border-subtle pb-2">
                  <span className="text-lg font-semibold">{section.title}</span>
                  <span className="text-sm text-dim tabular-nums">{section.count}</span>
                </h2>

                {section.status === "reading" ? (
                  <ul className="grid md:grid-cols-2 gap-3">
                    {section.books.map((book, index) => (
                      <ReadingCard
                        key={book.id}
                        book={book}
                        index={index}
                        busy={busyId === book.id}
                        onOpen={() => openBook(book.id, shelfOrder)}
                        onFinish={() => void handleStatus(book, "read")}
                      />
                    ))}
                  </ul>
                ) : (
                  section.groups.map((group) => (
                    <div key={group.label ?? "all"} className="space-y-3">
                      {group.label && (
                        <h3 className="flex items-baseline gap-2 text-sm">
                          <span className="font-semibold text-secondary tabular-nums">{group.label}</span>
                          <span className="text-xs text-dim tabular-nums">{group.count}</span>
                        </h3>
                      )}
                      <ul className={GRID_CLASS}>
                        {group.items.map((item, index) =>
                          item.kind === "book" ? (
                            <BookCard
                              key={item.book.id}
                              book={item.book}
                              index={index}
                              onOpen={() => openBook(item.book.id, shelfOrder)}
                            />
                          ) : (
                            <SeriesStack
                              key={`series-${item.key}`}
                              name={item.name}
                              books={item.books}
                              series={allSeries.get(item.key) ?? item.books}
                              index={index}
                              onOpen={() => setSeriesKey(item.key)}
                            />
                          ),
                        )}
                      </ul>
                    </div>
                  ))
                )}

                {(section.hidden > 0 || (expanded.has(section.status) && !filtering)) &&
                  section.status !== "reading" && (
                    <div className="flex justify-center">
                      <button
                        onClick={() => toggleExpanded(section.status)}
                        className={GHOST_BUTTON_CLASS}
                      >
                        {section.hidden > 0 ? `Show ${section.hidden} more` : "Show less"}
                      </button>
                    </div>
                  )}
              </section>
            ))
          )}
        </main>

        <AnimatePresence>
          {adding && (
            <Sheet key="add" label="Add a book" onClose={() => setAdding(false)}>
              <div className="p-5 sm:p-7 space-y-4">
                <h2 className="text-xl font-semibold pr-8">Add a book</h2>
                <AddBook
                  onSubmit={handleCreate}
                  onClose={() => setAdding(false)}
                  isShelved={isShelved}
                />
              </div>
            </Sheet>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {importing && (
            <Sheet key="import" label="Import from Goodreads" onClose={() => setImporting(false)}>
              <div className="p-5 sm:p-7 space-y-4">
                <h2 className="text-xl font-semibold pr-8">Import from Goodreads</h2>
                <ImportGoodreads
                  onImported={(result) => void handleImported(result)}
                  onClose={() => setImporting(false)}
                />
              </div>
            </Sheet>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {openSeries && (
            <Sheet
              key="series"
              wide
              label={openSeries.name}
              onClose={() => setSeriesKey(null)}
            >
              <SeriesPanel
                name={openSeries.name}
                books={openSeries.books}
                onOpenBook={(id) => openBook(id, openSeries.books.map((b) => b.id))}
              />
            </Sheet>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {detailBook && detail && (
            <Sheet key="detail" label={detailBook.title} onClose={() => setDetail(null)}>
              <BookDetail
                book={detailBook}
                editing={detail.editing}
                busy={busyId === detailBook.id}
                position={detailIndex >= 0 ? { index: detailIndex, total: detail.list.length } : null}
                onPrev={stepper(-1)}
                onNext={stepper(1)}
                onEdit={() => setDetail({ ...detail, editing: true })}
                onCancelEdit={() => setDetail({ ...detail, editing: false })}
                onSave={(form) => handleSave(detailBook, form)}
                onStatus={(next) => void handleStatus(detailBook, next)}
                onDelete={() => setDeleting(detailBook)}
                onUploadCover={(file) => void handleUploadCover(detailBook, file)}
                onRemoveUpload={() => void handleRemoveUpload(detailBook)}
              />
            </Sheet>
          )}
        </AnimatePresence>

        <ConfirmDialog
          isOpen={deleting !== null}
          title="Remove book"
          message={deleting ? `Take “${deleting.title}” off your shelf?` : ""}
          confirmLabel="Remove"
          onConfirm={() => void handleDelete()}
          onCancel={() => setDeleting(null)}
        />

        <Toast message={toast} onDismiss={() => setToast(null)} />
      </LayoutGroup>
      </OpenBookContext.Provider>
    </MotionConfig>
  );
}
