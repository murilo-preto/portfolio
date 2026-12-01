"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, MotionConfig } from "framer-motion";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { BookCard } from "@/components/books/BookCard";
import { BookDetail } from "@/components/books/BookDetail";
import { BookForm } from "@/components/books/BookForm";
import { Cover } from "@/components/books/Cover";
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
import { shelfItems } from "@/components/books/series";
import { SeriesStack } from "@/components/books/SeriesStack";
import { Sheet } from "@/components/books/Sheet";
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

// The bookshelf keeps metadata only: title, authors, dates, and an Open Library
// cover id. Search goes through Flask (/api/books/search), which falls back from
// Open Library to other providers, so the browser never calls any of them for
// it. Covers too: they load from the app's own cache (/api/books/covers), which
// fetches each one from covers.openlibrary.org once.


type Status = "idle" | "success" | "error";

// ─── Adding a book ───────────────────────────────────────────────────────────

function AddBook({
  onSubmit,
  onClose,
}: {
  onSubmit: (form: FormValues) => Promise<boolean>;
  onClose: () => void;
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
    return (
      <BookForm
        initial={picked}
        submitLabel="Add to shelf"
        onSubmit={onSubmit}
        onCancel={() => setPicked(null)}
      />
    );
  }

  return (
    <div className="space-y-3">
      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Title, author or ISBN"
          aria-label="Search for a book"
          minLength={2}
          maxLength={200}
          required
          autoFocus
          className={`${INPUT_CLASS} flex-1 min-w-0`}
        />
        <button type="submit" disabled={searching} className={PRIMARY_BUTTON_CLASS}>
          {searching ? "…" : "Search"}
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
          {answer.close_matches
            ? `No exact match. Closest on ${answer.source}:`
            : `From ${answer.source}`}
        </p>
      )}

      {results && results.length > 0 && (
        <ul className="divide-y divide-subtle rounded-lg border border-default">
          {results.map((r, i) => (
            <li key={`${r.ol_work_key ?? "manual"}-${i}`}>
              <button
                type="button"
                onClick={() => setPicked(formFromBook(r))}
                className="w-full flex gap-3 items-center p-2 text-left hover:bg-surface-hover transition-colors"
              >
                <Cover coverId={r.cover_id} title={r.title} size="S" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium truncate">{r.title}</span>
                  <span className="block text-xs text-muted truncate">
                    {[r.authors, r.published_year].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </button>
            </li>
          ))}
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
    <form onSubmit={handleImport} className="space-y-3">
      <p className="text-xs text-muted">
        On Goodreads, open My Books, then Import and export, and choose Export
        Library. Upload the CSV it gives you. Titles, authors, years, ISBNs,
        pages, shelves and dates read come across. Ratings and reviews
        don&apos;t. Books already on your shelf are skipped.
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
          {busy ? "Importing…" : "Import"}
        </button>
        <button type="button" onClick={onClose} className={GHOST_BUTTON_CLASS}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

/** The shelf's books grouped by section, with each section's series stacked. */
function useShelf(books: Book[]) {
  return useMemo(
    () =>
      SECTIONS.map((section) => {
        const shelf = books.filter((b) => b.status === section.status);
        return { ...section, count: shelf.length, items: shelfItems(shelf) };
      }).filter((section) => section.count > 0),
    [books],
  );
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
  // The open panels: a series (the stack's key) and, over it, one book.
  const [seriesKey, setSeriesKey] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ id: number; editing: boolean } | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

  const sections = useShelf(books);
  const openSeries = useMemo(() => {
    if (!seriesKey) return null;
    for (const section of sections) {
      for (const item of section.items) {
        if (item.kind === "series" && item.key === seriesKey) return item;
      }
    }
    return null;
  }, [sections, seriesKey]);
  const detailBook = detail ? (books.find((b) => b.id === detail.id) ?? null) : null;

  function report(next: Status, text: string) {
    setStatus(next);
    setMessage(text);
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
      setDetail({ id: book.id, editing: false });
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

  /** A card wired to this page's handlers; `index` staggers its entrance. */
  function card(book: Book, index: number) {
    return (
      <BookCard
        key={book.id}
        book={book}
        index={index}
        onOpen={() => setDetail({ id: book.id, editing: false })}
      />
    );
  }

  const missingCovers = books.filter(needsCover).length;
  const panelOpen = adding || importing;

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <main className="flex-1 px-4 py-6 md:px-6 md:py-8 max-w-5xl mx-auto space-y-8 text-primary">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold">Bookshelf</h1>
              <p className="text-sm text-muted mt-1">
                {books.length > 0
                  ? `${books.length} books. Only the details are kept, never the books themselves.`
                  : "What you've read, are reading and want to read. Only the details are kept, never the books themselves."}
              </p>
            </div>
            {!panelOpen && (
              <div className="flex gap-2 flex-wrap items-center">
                {!covers && missingCovers > 0 && (
                  <button onClick={() => void fillCovers()} className={GHOST_BUTTON_CLASS}>
                    Find covers ({missingCovers})
                  </button>
                )}
                <button onClick={() => setImporting(true)} className={GHOST_BUTTON_CLASS}>
                  Import from Goodreads
                </button>
                <button onClick={() => setAdding(true)} className={PRIMARY_BUTTON_CLASS}>
                  Add a book
                </button>
              </div>
            )}
          </div>

          {adding && (
            <div className="rounded-xl border border-default bg-surface-raised p-4 space-y-3">
              <h2 className="text-sm font-semibold">Add a book</h2>
              <AddBook onSubmit={handleCreate} onClose={() => setAdding(false)} />
            </div>
          )}
          {importing && (
            <div className="rounded-xl border border-default bg-surface-raised p-4 space-y-3">
              <h2 className="text-sm font-semibold">Import from Goodreads</h2>
              <ImportGoodreads
                onImported={(result) => void handleImported(result)}
                onClose={() => setImporting(false)}
              />
            </div>
          )}

          {covers && (
            <div className="flex items-center gap-3 text-sm text-muted">
              <span>
                Finding covers… {covers.checked} of {covers.total} checked, {covers.found} found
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

          {message && (
            <p className={`text-sm ${status === "success" ? "text-success" : "text-danger"}`}>
              {message}
            </p>
          )}

          {loading ? (
            <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-4 gap-y-6" aria-label="Loading">
              {Array.from({ length: 12 }, (_, i) => (
                <li key={i} className="aspect-[2/3] rounded-md bg-surface-hover motion-safe:animate-pulse" />
              ))}
            </ul>
          ) : sections.length === 0 ? (
            !panelOpen && (
              <div className="flex flex-col items-center justify-center gap-3 py-16 rounded-xl border-2 border-dashed border-default text-center">
                <p className="text-sm text-muted">Your shelf is empty.</p>
                <div className="flex gap-2">
                  <button onClick={() => setAdding(true)} className={PRIMARY_BUTTON_CLASS}>
                    Add a book
                  </button>
                  <button onClick={() => setImporting(true)} className={GHOST_BUTTON_CLASS}>
                    Import from Goodreads
                  </button>
                </div>
              </div>
            )
          ) : (
            sections.map((section) => (
              <section key={section.status} className="space-y-4">
                <h2 className="flex items-baseline gap-2">
                  <span className="text-lg font-semibold">{section.title}</span>
                  <span className="text-sm text-dim tabular-nums">{section.count}</span>
                </h2>
                <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-4 gap-y-6">
                  {section.items.map((item, index) =>
                    item.kind === "book" ? (
                      card(item.book, index)
                    ) : (
                      <SeriesStack
                        key={`series-${item.key}`}
                        name={item.name}
                        books={item.books}
                        index={index}
                        onOpen={() => setSeriesKey(item.key)}
                      />
                    ),
                  )}
                </ul>
              </section>
            ))
          )}
        </main>

        <AnimatePresence>
          {openSeries && (
            <Sheet
              key="series"
              wide
              label={openSeries.name}
              onClose={() => setSeriesKey(null)}
            >
              <div className="p-5 sm:p-7 space-y-5">
                <div className="pr-8">
                  <p className="text-xs uppercase tracking-wider text-muted">Series</p>
                  <h2 className="text-2xl font-bold font-serif leading-tight">{openSeries.name}</h2>
                  <p className="text-sm text-muted mt-1">
                    {openSeries.books.length} books
                    {openSeries.books[0]?.authors && ` · ${openSeries.books[0].authors}`}
                  </p>
                </div>
                <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-x-4 gap-y-6">
                  {openSeries.books.map((book, index) => card(book, index))}
                </ul>
              </div>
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
                onEdit={() => setDetail({ id: detailBook.id, editing: true })}
                onCancelEdit={() => setDetail({ id: detailBook.id, editing: false })}
                onSave={(form) => handleSave(detailBook, form)}
                onStatus={(next) => void handleStatus(detailBook, next)}
                onDelete={() => setDeleting(detailBook)}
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
      </LayoutGroup>
    </MotionConfig>
  );
}
