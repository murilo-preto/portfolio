"use client";

import { motion } from "framer-motion";
import { ExternalLink, Pencil, Trash2 } from "lucide-react";
import type { Book, BookStatus } from "@/lib/types";
import { coverLayoutId } from "./BookCard";
import { BookForm } from "./BookForm";
import { Cover } from "./Cover";
import { SECTIONS, STATUS_LABELS, formFromBook, formatDate, type FormValues } from "./model";
import { seriesOf } from "./series";
import { GHOST_BUTTON_CLASS } from "./ui";

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[0.7rem] uppercase tracking-wide text-dim">{label}</dt>
      <dd className="text-sm mt-0.5">{value}</dd>
    </div>
  );
}

/**
 * One book's panel: a large cover (grown from the shelf through the shared
 * layout id), everything stored about it, and its actions. Editing happens in
 * place, in the same panel.
 */
export function BookDetail({
  book,
  editing,
  busy,
  onEdit,
  onCancelEdit,
  onSave,
  onStatus,
  onDelete,
}: {
  book: Book;
  editing: boolean;
  busy: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: (form: FormValues) => Promise<boolean>;
  onStatus: (status: BookStatus) => void;
  onDelete: () => void;
}) {
  const series = seriesOf(book.title);
  const title = series?.bookTitle ?? book.title;

  return (
    <div className="grid sm:grid-cols-[minmax(0,15rem)_1fr] gap-6 p-5 sm:p-7">
      <motion.div
        layoutId={coverLayoutId(book.id)}
        className="w-40 sm:w-full mx-auto rounded-lg shadow-[0_18px_40px_-12px_rgb(0_0_0/0.5)] overflow-hidden"
      >
        <Cover coverId={book.cover_id} title={book.title} authors={book.authors} size="L" />
      </motion.div>

      <motion.div
        className="min-w-0 space-y-5"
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
            <div className="pr-8">
              {series && (
                <p className="text-xs uppercase tracking-wider text-muted mb-1">
                  {series.name}
                  {series.number != null && ` · Book ${series.number}`}
                </p>
              )}
              <h2 className="text-2xl font-bold leading-tight font-serif">{title}</h2>
              {book.authors && <p className="text-secondary mt-1">{book.authors}</p>}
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
              {book.ol_work_key && (
                <Fact
                  label="Open Library"
                  value={
                    <a
                      href={`https://openlibrary.org/works/${book.ol_work_key}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 underline decoration-dotted underline-offset-2 hover:text-secondary"
                    >
                      {book.ol_work_key}
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  }
                />
              )}
            </dl>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <select
                value={book.status}
                disabled={busy}
                onChange={(e) => onStatus(e.target.value as BookStatus)}
                aria-label="Shelf"
                className="text-sm px-3 py-1.5 rounded-lg border border-default bg-surface-raised"
              >
                {SECTIONS.map((s) => (
                  <option key={s.status} value={s.status}>
                    {STATUS_LABELS[s.status]}
                  </option>
                ))}
              </select>
              <button onClick={onEdit} disabled={busy} className={GHOST_BUTTON_CLASS}>
                <span className="inline-flex items-center gap-1.5">
                  <Pencil size={12} /> Edit
                </span>
              </button>
              <button onClick={onDelete} disabled={busy} className={GHOST_BUTTON_CLASS}>
                <span className="inline-flex items-center gap-1.5 text-danger">
                  <Trash2 size={12} /> Remove
                </span>
              </button>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
