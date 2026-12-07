import type { Book, BookSearchResult, BookStatus } from "@/lib/types";

// Shelf data helpers shared by the bookshelf page and its components. Flask
// validates every value; these only shape what the page sends and shows.

export const SECTIONS: { status: BookStatus; title: string; empty: string }[] = [
  { status: "reading", title: "Reading", empty: "Nothing in progress" },
  { status: "read", title: "Read", empty: "No finished books yet" },
  { status: "want", title: "Want to read", empty: "Nothing on the wish list" },
  { status: "on_hold", title: "On hold", empty: "Nothing put down" },
];

export const STATUS_LABELS: Record<BookStatus, string> = {
  reading: "Reading",
  read: "Read",
  want: "Want to read",
  on_hold: "On hold",
};

export type FormValues = {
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
  googleCoverId: string | null;
  calibreId: number | null;
};

export const EMPTY_FORM: FormValues = {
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
  googleCoverId: null,
  calibreId: null,
};

/** Today as YYYY-MM-DD in the browser's own time zone, not UTC. */
export function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function formFromBook(book: Book | BookSearchResult, status?: BookStatus): FormValues {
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
    googleCoverId: book.google_cover_id,
    calibreId: book.calibre_id,
  };
}

export function optionalNumber(value: string): number | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : Number(trimmed);
}

/**
 * The JSON body for a create or update. Flask validates it; this only shapes
 * it, dropping the dates a status does not allow so a switch on the form
 * doesn't leave a stale date behind for Flask to refuse.
 */
export function bodyFromForm(form: FormValues) {
  return {
    title: form.title.trim(),
    authors: form.authors.trim() || null,
    published_year: optionalNumber(form.year),
    isbn: form.isbn.trim() || null,
    pages: optionalNumber(form.pages),
    ol_work_key: form.olWorkKey,
    cover_id: form.coverId,
    google_cover_id: form.googleCoverId,
    calibre_id: form.calibreId,
    status: form.status,
    started_on: form.status === "want" ? null : form.startedOn || null,
    finished_on: form.status === "read" ? form.finishedOn || null : null,
  };
}

/** What a quick status change sends: the dates follow the move. */
export function statusChangeBody(book: Book, status: BookStatus) {
  if (status === "want") return { status, started_on: null, finished_on: null };
  if (status === "reading") {
    return { status, started_on: book.started_on ?? today(), finished_on: null };
  }
  // Put down: when it was started still holds, a finish doesn't.
  if (status === "on_hold") return { status, finished_on: null };
  return { status, finished_on: book.finished_on ?? today() };
}

/** No cover yet, and no lookup has asked about it. */
export function needsCover(book: Book): boolean {
  return (
    book.cover_id == null &&
    book.google_cover_id == null &&
    book.calibre_id == null &&
    book.cover_upload == null &&
    !book.cover_checked
  );
}

export async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    return typeof data?.error === "string" ? data.error : fallback;
  } catch {
    return fallback;
  }
}

/** Year and 1-based month of a YYYY-MM-DD, or null when it isn't one. */
export function monthOf(iso: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})/.exec(iso);
  return match ? { year: Number(match[1]), month: Number(match[2]) } : null;
}

/** Reading dates are kept to the month: "Mar 2025". */
export function formatMonth(iso: string): string {
  const parsed = monthOf(iso);
  if (!parsed) return iso;
  return new Date(parsed.year, parsed.month - 1, 1).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
  });
}
