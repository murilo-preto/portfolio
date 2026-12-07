// Shared types for API responses

export interface User {
  id: number;
  username: string;
}

export interface TimeEntry {
  id: number;
  category: string;
  start_time: string;
  end_time: string;
  /** Optional free text describing what was actually done. Null on entries
   *  logged before notes existed, and on any entry left blank. */
  note: string | null;
  duration_seconds?: number;
}

export interface FinanceEntry {
  id: number;
  category: string;
  product_name: string;
  price: number;
  purchase_date: string;
  status: "planned" | "done";
}

export interface Category {
  id: number;
  name: string;
}

export interface FinanceCategory {
  id: number;
  name: string;
}

export interface Tag {
  id: number;
  name: string;
}

export type RecurrenceRule = "none" | "daily" | "weekly" | "monthly";

export interface TodoItem {
  id: number;
  category: string;
  title: string;
  description: string | null;
  priority: "low" | "medium" | "high";
  status: "pending" | "in_progress" | "completed";
  due_date: string | null;
  recurrence_rule: RecurrenceRule;
  recurrence_parent_id: number | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  tags: Tag[];
  /** Completed focus sessions aimed at this task, and their total length.
   *  Derived server-side from `pomodoro_sessions`, so there is no counter to
   *  drift; both are 0 for a task nothing has been focused on. */
  focus_sessions: number;
  focus_seconds: number;
}

export type SessionType = "pomodoro" | "short_break" | "long_break";
export type SessionStatus = "in_progress" | "completed" | "cancelled";

export interface PomodoroSession {
  id: number;
  todo_id: number | null;
  todo_title: string | null;
  session_type: SessionType;
  duration_seconds: number;
  status: SessionStatus;
  session_date: string;
  created_at: string;
}

export interface PomodoroStats {
  username: string;
  stats: {
    total: {
      sessions: number;
      total_seconds: number;
    };
    today: {
      sessions: number;
      total_seconds: number;
    };
    week: {
      sessions: number;
      total_seconds: number;
    };
    today_breaks: {
      sessions: number;
      total_seconds: number;
    };
  };
}

export interface PomodoroSettings {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
}

// TODO API Response types
export interface TodoApiResponse {
  username: string;
  items: TodoItem[];
}

export interface PomodoroSessionsResponse {
  username: string;
  sessions: PomodoroSession[];
}

// TODO filter types
export type StatusFilter = "all" | "pending" | "in_progress" | "completed";
export type PriorityFilter = "all" | "low" | "medium" | "high";

// API Response types
export interface ApiResponse<T = unknown> {
  username?: string;
  entries?: T[];
  categories?: Category[];
  message?: string;
  error?: string;
  authenticated?: boolean;
  user_id?: number;
  access_token?: string;
}

export interface AuthResponse {
  authenticated: true;
  user_id: number;
  username: string;
}

export interface ErrorResponse {
  error: string;
}

/** Where a book sits on the shelf. */
/** "on_hold": put down, paused for now or dropped. */
export type BookStatus = "want" | "reading" | "read" | "on_hold";

/** A book on the user's shelf: its metadata, never the book itself. */
export interface Book {
  id: number;
  title: string;
  authors: string | null;
  published_year: number | null;
  isbn: string | null;
  pages: number | null;
  /** Open Library work key ("OL45804W"); null for books typed in by hand. */
  ol_work_key: string | null;
  /** Open Library cover id; the image is stored with the book once fetched. */
  cover_id: number | null;
  /**
   * Google Books volume id, for a book Open Library has no cover for. The
   * image is stored with the book once fetched; cover_id wins when both are set.
   */
  google_cover_id: string | null;
  /**
   * The book's id in the user's own Calibre library, when it was added from
   * there or matched to it. Its cover wins over Open Library's and Google's.
   */
  calibre_id: number | null;
  /** Version of the user's own cover, bumped by each upload; null for none. */
  cover_upload: number | null;
  /** A cover lookup already ran for this book (found or not). */
  cover_checked: boolean;
  status: BookStatus;
  /** ISO dates, YYYY-MM-DD. None for "want"; no finish while "reading". */
  started_on: string | null;
  finished_on: string | null;
}

/**
 * A search hit, shaped like the fields a book can hold. Only Open Library hits
 * carry `ol_work_key` and `cover_id`, and only Google Books hits
 * `google_cover_id`, and only Calibre hits `calibre_id`; the other providers
 * leave them null.
 */
export type BookSearchResult = Omit<
  Book,
  "id" | "cover_checked" | "cover_upload" | "status" | "started_on" | "finished_on"
>;

/** What GET /api/books/search answers. */
export interface BookSearchResponse {
  results: BookSearchResult[];
  /** The provider that answered; null when none had anything. */
  source: "Calibre" | "Open Library" | "Google Books" | "Inventaire" | null;
  /** Nothing matched as typed; these are the nearest hits instead. */
  close_matches: boolean;
}

/** What POST /api/books/import/goodreads reports. `line` is the CSV line. */
export interface BookImportResult {
  imported: number;
  skipped: { line: number; title: string; reason: string }[];
  failed: { line: number; title: string; error: string }[];
}

/** One batch of POST /api/books/covers/fill. */
export interface CoverFillResult {
  checked: number;
  found: number;
  remaining: number;
}
