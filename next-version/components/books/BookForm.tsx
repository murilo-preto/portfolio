"use client";

import { useState } from "react";
import type { BookStatus } from "@/lib/types";
import { coverKey } from "@/lib/cover-url";
import { Cover } from "./Cover";
import { SECTIONS, STATUS_LABELS, type FormValues } from "./model";
import { Field, GHOST_BUTTON_CLASS, INPUT_CLASS, PRIMARY_BUTTON_CLASS } from "./ui";

export function BookForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  cancelLabel = "Cancel",
}: {
  initial: FormValues;
  submitLabel: string;
  cancelLabel?: string;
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

  const formCover = coverKey({
    cover_id: form.coverId,
    google_cover_id: form.googleCoverId,
    calibre_id: form.calibreId,
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex gap-4">
        {formCover != null && (
          <div className="w-20 shrink-0 hidden sm:block">
            <Cover cover={formCover} title={form.title} authors={form.authors} size="M" />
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
          {cancelLabel}
        </button>
      </div>
    </form>
  );
}
