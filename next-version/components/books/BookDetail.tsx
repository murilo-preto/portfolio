"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  BookCheck,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ImageOff,
  ImageUp,
  Pencil,
  Trash2,
} from "lucide-react";
import { ACCEPTED_COVER_TYPES } from "@/lib/resize-cover";
import type { Book, BookStatus } from "@/lib/types";
import { coverLayoutId } from "./BookCard";
import { BookForm } from "./BookForm";
import { Cover } from "./Cover";
import { SECTIONS, STATUS_LABELS, formFromBook, formatDate, type FormValues } from "./model";
import { seriesOf } from "./series";
import { GHOST_BUTTON_CLASS, IN_CALIBRE } from "./ui";

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[0.7rem] uppercase tracking-wide text-dim">{label}</dt>
      <dd className="text-sm mt-0.5">{value}</dd>
    </div>
  );
}

/** Which shelf the book is on, as three segments; the current one is filled. */
function ShelfSwitch({
  value,
  disabled,
  onChange,
}: {
  value: BookStatus;
  disabled: boolean;
  onChange: (status: BookStatus) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Shelf"
      className="inline-flex rounded-lg border border-default bg-surface-inset p-0.5"
    >
      {SECTIONS.map((s) => {
        const active = s.status === value;
        return (
          <button
            key={s.status}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => !active && onChange(s.status)}
            className={
              "px-3 py-1 rounded-md text-xs font-medium transition-colors disabled:opacity-50 " +
              (active
                ? "bg-invert text-invert-fg shadow-sm"
                : "text-muted hover:text-primary hover:bg-surface-hover")
            }
          >
            {STATUS_LABELS[s.status]}
          </button>
        );
      })}
    </div>
  );
}

/** The next step for a book: finish what's in progress, start what's wished for. */
const QUICK_ACTION: Partial<Record<BookStatus, { to: BookStatus; label: string; icon: typeof Check }>> = {
  reading: { to: "read", label: "Mark finished", icon: Check },
  want: { to: "reading", label: "Start reading", icon: BookOpen },
};

/** Typing in a field owns the arrow keys. */
function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

/**
 * One book's panel: a large cover (grown from the shelf through the shared
 * layout id), everything stored about it, and its actions. Editing happens in
 * place, in the same panel. ← and → step through the books the panel was
 * opened from.
 */
export function BookDetail({
  book,
  editing,
  busy,
  position,
  onPrev,
  onNext,
  onEdit,
  onCancelEdit,
  onSave,
  onStatus,
  onDelete,
  onUploadCover,
  onRemoveUpload,
}: {
  book: Book;
  editing: boolean;
  busy: boolean;
  /** "3 of 12" within the list it was opened from; null when it stands alone. */
  position: { index: number; total: number } | null;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: (form: FormValues) => Promise<boolean>;
  onStatus: (status: BookStatus) => void;
  onDelete: () => void;
  /** A cover image the user chose, not yet resized. */
  onUploadCover: (file: File) => void;
  onRemoveUpload: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const series = seriesOf(book.title);
  const title = series?.bookTitle ?? book.title;
  const quick = QUICK_ACTION[book.status];

  const stepRef = useRef({ onPrev, onNext, editing });
  useEffect(() => {
    stepRef.current = { onPrev, onNext, editing };
  });
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const { onPrev, onNext, editing } = stepRef.current;
      if (editing || isTyping(e.target) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowLeft" && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === "ArrowRight" && onNext) {
        e.preventDefault();
        onNext();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="grid sm:grid-cols-[minmax(0,15rem)_1fr] gap-6 p-5 sm:p-7">
      {position && position.total > 1 && !editing && (
        <div className="absolute right-12 top-3 z-10 flex items-center gap-0.5 text-xs text-muted">
          <button
            onClick={onPrev ?? undefined}
            disabled={!onPrev}
            aria-label="Previous book"
            title="Previous book (←)"
            className="p-1.5 rounded-lg hover:text-primary hover:bg-surface-hover transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="tabular-nums px-0.5">
            {position.index + 1} / {position.total}
          </span>
          <button
            onClick={onNext ?? undefined}
            disabled={!onNext}
            aria-label="Next book"
            title="Next book (→)"
            className="p-1.5 rounded-lg hover:text-primary hover:bg-surface-hover transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      <motion.div
        layoutId={coverLayoutId(book.id)}
        className="w-40 sm:w-full mx-auto rounded-lg shadow-[0_18px_40px_-12px_rgb(0_0_0/0.5)] overflow-hidden"
      >
        <Cover book={book} title={book.title} authors={book.authors} size="L" />
      </motion.div>

      <motion.div
        key={book.id}
        className="min-w-0 space-y-5 sm:pt-6"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.12, duration: 0.3 }}
      >
        {editing ? (
          <>
            <h2 className="text-lg font-semibold pr-8">Edit book</h2>
            <BookForm
              key={book.id}
              initial={formFromBook(book)}
              submitLabel="Save"
              onSubmit={onSave}
              onCancel={onCancelEdit}
            />
          </>
        ) : (
          <>
            <div>
              {series && (
                <p className="text-xs uppercase tracking-wider text-muted mb-1">
                  {series.name}
                  {series.number != null && ` · Book ${series.number}`}
                </p>
              )}
              <h2 className="text-2xl font-bold leading-tight font-serif">{title}</h2>
              {book.authors && <p className="text-secondary mt-1">{book.authors}</p>}
              {book.calibre_id != null && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-default bg-surface-raised px-2.5 py-1 text-xs text-secondary">
                  <BookCheck size={13} aria-hidden="true" /> {IN_CALIBRE}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <ShelfSwitch value={book.status} disabled={busy} onChange={onStatus} />
              {quick && (
                <button
                  onClick={() => onStatus(quick.to)}
                  disabled={busy}
                  className="px-3 py-1.5 rounded-lg bg-invert text-invert-fg text-xs font-medium disabled:opacity-50 hover:opacity-90 transition-opacity"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <quick.icon size={13} aria-hidden="true" /> {quick.label}
                  </span>
                </button>
              )}
            </div>

            <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
              {book.published_year != null && (
                <Fact label="Published" value={book.published_year} />
              )}
              {book.pages != null && <Fact label="Pages" value={book.pages} />}
              {book.started_on && <Fact label="Started" value={formatDate(book.started_on)} />}
              {book.finished_on && (
                <Fact label="Finished" value={formatDate(book.finished_on)} />
              )}
              {book.isbn && (
                <Fact label="ISBN" value={<span className="font-mono">{book.isbn}</span>} />
              )}
            </dl>

            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-subtle">
              <div className="flex flex-wrap gap-2 pt-3">
                <button onClick={onEdit} disabled={busy} className={GHOST_BUTTON_CLASS}>
                  <span className="inline-flex items-center gap-1.5">
                    <Pencil size={12} /> Edit
                  </span>
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept={ACCEPTED_COVER_TYPES}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    // Cleared, so choosing the same file again still fires.
                    e.target.value = "";
                    if (file) onUploadCover(file);
                  }}
                />
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                  className={GHOST_BUTTON_CLASS}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <ImageUp size={12} /> {book.cover_upload != null ? "Change cover" : "Upload cover"}
                  </span>
                </button>
                {book.cover_upload != null && (
                  <button
                    onClick={onRemoveUpload}
                    disabled={busy}
                    title={
                      book.calibre_id != null
                        ? "Back to your Calibre library's cover"
                        : book.cover_id != null
                          ? "Back to Open Library's cover"
                          : book.google_cover_id != null
                            ? "Back to Google Books' cover"
                            : "Back to a drawn cover"
                    }
                    className={GHOST_BUTTON_CLASS}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ImageOff size={12} /> Remove cover
                    </span>
                  </button>
                )}
                <button onClick={onDelete} disabled={busy} className={GHOST_BUTTON_CLASS}>
                  <span className="inline-flex items-center gap-1.5 text-danger">
                    <Trash2 size={12} /> Remove
                  </span>
                </button>
              </div>
              {book.ol_work_key && (
                <a
                  href={`https://openlibrary.org/works/${book.ol_work_key}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto pt-3 inline-flex items-center gap-1 text-xs text-muted hover:text-primary underline decoration-dotted underline-offset-2"
                >
                  View on Open Library
                  <ExternalLink size={11} aria-hidden="true" />
                </a>
              )}
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
