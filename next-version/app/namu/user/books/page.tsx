"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import type {
  Book,
  BookImportResult,
  BookSearchResponse,
  BookSearchResult,
  BookStatus,
  CoverFillResult,
} from "@/lib/types";
import { coverUrl } from "@/lib/cover-url";
import { warmFetch } from "@/lib/prefetch";

// The bookshelf keeps metadata only: title, authors, dates, and an Open Library
// cover id. Search goes through Flask (/api/books/search), which falls back from
// Open Library to other providers, so the browser never calls any of them for
// it. Covers too: they load from the app's own cache (/api/books/covers), which
// fetches each one from covers.openlibrary.org once.

const SECTIONS: { status: BookStatus; title: string; empty: string }[] = [
  { status: "reading", title: "Reading", empty: "Nothing in progress" },
  { status: "read", title: "Read", empty: "No finished books yet" },
  { status: "want", title: "Want to read", empty: "Nothing on the wish list" },
];

const STATUS_LABELS: Record<BookStatus, string> = {
  reading: "Reading",
  read: "Read",
  want: "Want to read",
};

type Status = "idle" | "success" | "error";

type FormValues = {
  title: string;
  authors: string;
  year: string;
  isbn: string;
  pages: string;
  status: BookStatus;
  startedOn: string;
  finishedOn: string;
  /** Carried from a search hit or the stored book; not editable on the form. */
  olWorkKey: string | null;
  coverId: number | null;
};

const EMPTY_FORM: FormValues = {
  title: "",
  authors: "",
  year: "",
  isbn: "",
  pages: "",
  status: "read",
  startedOn: "",
  finishedOn: "",
  olWorkKey: null,
  coverId: null,
};

/** Today as YYYY-MM-DD in the browser's own time zone, not UTC. */
function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function formFromBook(book: Book | BookSearchResult, status?: BookStatus): FormValues {
  const stored = "status" in book ? book : null;
  return {
    title: book.title,
    authors: book.authors ?? "",
    year: book.published_year == null ? "" : String(book.published_year),
    isbn: book.isbn ?? "",
    pages: book.pages == null ? "" : String(book.pages),
    status: stored?.status ?? status ?? "read",
    startedOn: stored?.started_on ?? "",
    finishedOn: stored?.finished_on ?? "",
    olWorkKey: book.ol_work_key,
    coverId: book.cover_id,
  };
}

function optionalNumber(value: string): number | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : Number(trimmed);
}

/**
 * The JSON body for a create or update. Flask validates it; this only shapes
 * it, dropping the dates a status does not allow so a switch on the form
 * doesn't leave a stale date behind for Flask to refuse.
 */
function bodyFromForm(form: FormValues) {
  return {
    title: form.title.trim(),
    authors: form.authors.trim() || null,
    published_year: optionalNumber(form.year),
    isbn: form.isbn.trim() || null,
    pages: optionalNumber(form.pages),
    ol_work_key: form.olWorkKey,
    cover_id: form.coverId,
    status: form.status,
    started_on: form.status === "want" ? null : form.startedOn || null,
    finished_on: form.status === "read" ? form.finishedOn || null : null,
  };
}

/** What a quick status change sends: the dates follow the move. */
function statusChangeBody(book: Book, status: BookStatus) {
  if (status === "want") return { status, started_on: null, finished_on: null };
  if (status === "reading") {
    return { status, started_on: book.started_on ?? today(), finished_on: null };
  }
  return { status, finished_on: book.finished_on ?? today() };
}

/** No cover yet, and Open Library has not been asked about it. */
function needsCover(book: Book): boolean {
  return book.cover_id == null && !book.cover_checked;
}

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    return typeof data?.error === "string" ? data.error : fallback;
  } catch {
    return fallback;
  }
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// ─── Shared UI ───────────────────────────────────────────────────────────────

const INPUT_CLASS =
  "px-3 py-2 rounded-lg border border-strong bg-surface-raised text-sm " +
  "focus:outline-none focus:ring-2 focus:ring-neutral-400";

const GHOST_BUTTON_CLASS =
  "text-xs px-2.5 py-1.5 rounded-lg border border-default bg-surface-raised " +
  "hover:bg-surface-hover transition-colors disabled:opacity-40 " +
  "disabled:cursor-not-allowed";

const PRIMARY_BUTTON_CLASS =
  "px-4 py-2 rounded-lg bg-invert text-invert-fg text-sm font-medium " +
  "disabled:opacity-50 hover:opacity-90 transition-opacity";

function Field({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-1 text-xs text-muted ${className}`}>
      {label}
      {children}
    </label>
  );
}

function Cover({
  coverId,
  title,
  size,
}: {
  coverId: number | null;
  title: string;
  size: "S" | "M";
}) {
  const frame =
    size === "M"
      ? "w-full aspect-[2/3] rounded-lg"
      : "w-10 aspect-[2/3] rounded shrink-0";
  if (coverId == null) {
    return (
      <div
        className={`${frame} border border-default bg-surface-hover flex items-center justify-center p-2 overflow-hidden`}
        aria-hidden="true"
      >
        {size === "M" && (
          <span className="text-xs text-muted text-center line-clamp-4">{title}</span>
        )}
      </div>
    );
  }
  return (
    // A plain <img>: the cover cache already serves these at their final
    // size, so next/image's optimizer would only resize them again.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={coverUrl(coverId, size)}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      className={`${frame} object-cover border border-default bg-surface-hover`}
    />
  );
}

// ─── Form ────────────────────────────────────────────────────────────────────

function BookForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: FormValues;
  submitLabel: string;
  onSubmit: (form: FormValues) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FormValues>(initial);
  const [busy, setBusy] = useState(false);

  function set<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await onSubmit(form);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex gap-4">
        {form.coverId != null && (
          <div className="w-20 shrink-0 hidden sm:block">
            <Cover coverId={form.coverId} title={form.title} size="M" />
          </div>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
          <Field label="Title" className="col-span-2 sm:col-span-4">
            <input
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              maxLength={255}
              required
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Authors" className="col-span-2 sm:col-span-4">
            <input
              value={form.authors}
              onChange={(e) => set("authors", e.target.value)}
              maxLength={500}
              placeholder="Separate several with commas"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Year">
            <input
              value={form.year}
              onChange={(e) => set("year", e.target.value)}
              inputMode="numeric"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="Pages">
            <input
              value={form.pages}
              onChange={(e) => set("pages", e.target.value)}
              inputMode="numeric"
              className={INPUT_CLASS}
            />
          </Field>
          <Field label="ISBN" className="col-span-2">
            <input
              value={form.isbn}
              onChange={(e) => set("isbn", e.target.value)}
              className={`${INPUT_CLASS} font-mono`}
            />
          </Field>
          <Field label="Shelf" className="col-span-2">
            <select
              value={form.status}
              onChange={(e) => set("status", e.target.value as BookStatus)}
              className={INPUT_CLASS}
            >
              {SECTIONS.map((s) => (
                <option key={s.status} value={s.status}>
                  {STATUS_LABELS[s.status]}
                </option>
              ))}
            </select>
          </Field>
          {form.status !== "want" && (
            <Field label="Started">
              <input
                type="date"
                value={form.startedOn}
                onChange={(e) => set("startedOn", e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
          )}
          {form.status === "read" && (
            <Field label="Finished">
              <input
                type="date"
                value={form.finishedOn}
                onChange={(e) => set("finishedOn", e.target.value)}
                className={INPUT_CLASS}
              />
            </Field>
          )}
        </div>
      </div>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON_CLASS}>
          {busy ? "…" : submitLabel}
        </button>
        <button type="button" onClick={onCancel} className={GHOST_BUTTON_CLASS}>
          Cancel
        </button>
      </div>
    </form>
  );
}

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
        <p className="text-sm text-red-500">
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
      {error && <p className="text-sm text-red-500">{error}</p>}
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

// ─── Shelf ───────────────────────────────────────────────────────────────────

function BookCard({
  book,
  busy,
  onStatus,
  onEdit,
  onDelete,
}: {
  book: Book;
  busy: boolean;
  onStatus: (status: BookStatus) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const dates =
    book.status === "read" && book.finished_on
      ? `Finished ${formatDate(book.finished_on)}`
      : book.status === "reading" && book.started_on
        ? `Since ${formatDate(book.started_on)}`
        : null;

  return (
    <li className="flex flex-col gap-2">
      <Cover coverId={book.cover_id} title={book.title} size="M" />
      <div className="min-w-0">
        <p className="text-sm font-medium leading-snug line-clamp-2">{book.title}</p>
        {book.authors && (
          <p className="text-xs text-muted truncate">{book.authors}</p>
        )}
        <p className="text-xs text-dim">
          {[book.published_year, dates].filter(Boolean).join(" · ")}
        </p>
      </div>
      <div className="flex gap-1 flex-wrap mt-auto">
        <select
          value={book.status}
          disabled={busy}
          onChange={(e) => onStatus(e.target.value as BookStatus)}
          aria-label={`Shelf for ${book.title}`}
          className="text-xs px-1.5 py-1 rounded-lg border border-default bg-surface-raised flex-1 min-w-0"
        >
          {SECTIONS.map((s) => (
            <option key={s.status} value={s.status}>
              {STATUS_LABELS[s.status]}
            </option>
          ))}
        </select>
        <button onClick={onEdit} disabled={busy} className={GHOST_BUTTON_CLASS}>
          Edit
        </button>
        <button
          onClick={onDelete}
          disabled={busy}
          aria-label={`Remove ${book.title}`}
          className={GHOST_BUTTON_CLASS}
        >
          ✕
        </button>
      </div>
    </li>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function BooksPage() {
  const [books, setBooks] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [covers, setCovers] = useState<{ checked: number; found: number; total: number } | null>(
    null,
  );
  const stopCovers = useRef(false);
  const [editing, setEditing] = useState<Book | null>(null);
  const [deleting, setDeleting] = useState<Book | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string | null>(null);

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

  async function handleEdit(form: FormValues) {
    if (!editing) return false;
    const ok = await send(
      `/api/books/${editing.id}`,
      "PATCH",
      bodyFromForm(form),
      "Failed to save book",
    );
    if (ok) {
      setEditing(null);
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
      report("success", `Removed “${book.title}”.`);
      await load();
    }
    setBusyId(null);
  }

  const missingCovers = books.filter(needsCover).length;

  return (
    <main className="flex-1 px-4 py-6 md:px-6 md:py-8 max-w-4xl mx-auto space-y-6 text-primary">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">Bookshelf</h1>
        <p className="text-sm text-muted mt-1">
          What you&apos;ve read, are reading and want to read. Only the details
          are kept, never the books themselves.
        </p>
      </div>

      {editing ? (
        <div className="rounded-xl border border-default bg-surface-raised p-4 space-y-3">
          <h2 className="text-sm font-semibold">Edit book</h2>
          <BookForm
            key={editing.id}
            initial={formFromBook(editing)}
            submitLabel="Save"
            onSubmit={handleEdit}
            onCancel={() => setEditing(null)}
          />
        </div>
      ) : adding ? (
        <div className="rounded-xl border border-default bg-surface-raised p-4 space-y-3">
          <h2 className="text-sm font-semibold">Add a book</h2>
          <AddBook onSubmit={handleCreate} onClose={() => setAdding(false)} />
        </div>
      ) : importing ? (
        <div className="rounded-xl border border-default bg-surface-raised p-4 space-y-3">
          <h2 className="text-sm font-semibold">Import from Goodreads</h2>
          <ImportGoodreads
            onImported={(result) => void handleImported(result)}
            onClose={() => setImporting(false)}
          />
        </div>
      ) : (
        <div className="flex gap-2 flex-wrap items-center">
          <button onClick={() => setAdding(true)} className={PRIMARY_BUTTON_CLASS}>
            Add a book
          </button>
          <button onClick={() => setImporting(true)} className={GHOST_BUTTON_CLASS}>
            Import from Goodreads
          </button>
          {!covers && missingCovers > 0 && (
            <button onClick={() => void fillCovers()} className={GHOST_BUTTON_CLASS}>
              Find covers ({missingCovers})
            </button>
          )}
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
        <p
          className={`text-sm ${status === "success" ? "text-tint-green-ink dark:text-green-400" : "text-red-500"}`}
        >
          {message}
        </p>
      )}

      {loading ? (
        <p className="text-xs text-muted uppercase tracking-wide">Loading…</p>
      ) : (
        SECTIONS.map((section) => {
          const shelf = books.filter((b) => b.status === section.status);
          return (
            <section key={section.status} className="space-y-3">
              <h2 className="text-xs text-muted uppercase tracking-wide">
                {section.title} · {shelf.length}
              </h2>
              {shelf.length === 0 ? (
                <div className="flex items-center justify-center h-20 rounded-xl border-2 border-dashed border-default text-sm text-dim">
                  {section.empty}
                </div>
              ) : (
                <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {shelf.map((book) => (
                    <BookCard
                      key={book.id}
                      book={book}
                      busy={busyId === book.id}
                      onStatus={(next) => void handleStatus(book, next)}
                      onEdit={() => {
                        setAdding(false);
                        setEditing(book);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      onDelete={() => setDeleting(book)}
                    />
                  ))}
                </ul>
              )}
            </section>
          );
        })
      )}

      <ConfirmDialog
        isOpen={deleting !== null}
        title="Remove book"
        message={deleting ? `Take “${deleting.title}” off your shelf?` : ""}
        confirmLabel="Remove"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleting(null)}
      />
    </main>
  );
}
