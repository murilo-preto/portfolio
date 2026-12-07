"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { coverKey } from "@/lib/cover-url";
import { Cover } from "./Cover";
import { MonthField } from "./MonthField";
import { today, type FormValues } from "./model";
import {
  Field,
  INPUT_CLASS,
  PRIMARY_BUTTON_CLASS,
  ShelfSwitch,
} from "./ui";

const FIELD_INPUT = `${INPUT_CLASS} w-full min-w-0`;

/** The form settles in a section at a time. */
function rise(index: number) {
  return {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: 0.05 + index * 0.06, duration: 0.3, ease: [0.2, 0.8, 0.2, 1] },
  } as const;
}

const SWAP = { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] } as const;

function Section({
  title,
  index,
  children,
}: {
  title: string;
  index: number;
  children: React.ReactNode;
}) {
  return (
    <motion.section className="space-y-3" {...rise(index)}>
      <h3 className="text-[0.7rem] uppercase tracking-wide text-dim">{title}</h3>
      {children}
    </motion.section>
  );
}

/**
 * Add or edit one book: what it is, then where it sits on your shelf. Reading
 * dates are picked to the month (MonthField). `showCover` is off inside the
 * book's own panel, which already shows it large beside the form.
 */
export function BookForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  cancelLabel = "Cancel",
  showCover = true,
}: {
  initial: FormValues;
  submitLabel: string;
  cancelLabel?: string;
  onSubmit: (form: FormValues) => Promise<boolean>;
  onCancel: () => void;
  showCover?: boolean;
}) {
  const [form, setForm] = useState<FormValues>(initial);
  const [busy, setBusy] = useState(false);
  const now = today();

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
    <form onSubmit={handleSubmit} className="space-y-6">
      <motion.div className="flex gap-5" {...rise(0)}>
        {showCover && formCover != null && (
          <div className="w-24 shrink-0 hidden sm:block rounded-md overflow-hidden shadow-[0_8px_20px_-8px_rgb(0_0_0/0.45)] self-start">
            <Cover cover={formCover} title={form.title} authors={form.authors} size="M" />
          </div>
        )}
        <div className="flex-1 min-w-0 space-y-3">
          <Field label="Title">
            <input
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              maxLength={255}
              required
              className={`${FIELD_INPUT} text-base font-serif font-semibold`}
            />
          </Field>
          <Field label="Authors">
            <input
              value={form.authors}
              onChange={(e) => set("authors", e.target.value)}
              maxLength={500}
              placeholder="Separate several with commas"
              className={FIELD_INPUT}
            />
          </Field>
        </div>
      </motion.div>

      <Section title="Edition" index={1}>
        <div className="grid grid-cols-2 sm:grid-cols-[6rem_6rem_1fr] gap-3">
          <Field label="Published">
            <input
              value={form.year}
              onChange={(e) => set("year", e.target.value)}
              inputMode="numeric"
              placeholder="Year"
              className={`${FIELD_INPUT} tabular-nums`}
            />
          </Field>
          <Field label="Pages">
            <input
              value={form.pages}
              onChange={(e) => set("pages", e.target.value)}
              inputMode="numeric"
              className={`${FIELD_INPUT} tabular-nums`}
            />
          </Field>
          <Field label="ISBN" className="col-span-2 sm:col-span-1">
            <input
              value={form.isbn}
              onChange={(e) => set("isbn", e.target.value)}
              className={`${FIELD_INPUT} font-mono`}
            />
          </Field>
        </div>
      </Section>

      <Section title="Your reading" index={2}>
        <ShelfSwitch value={form.status} onChange={(status) => set("status", status)} />
        <AnimatePresence mode="wait" initial={false}>
          {form.status === "want" ? (
            <motion.p
              key="no-dates"
              className="text-xs text-dim"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={SWAP}
            >
              Dates come once you start it.
            </motion.p>
          ) : (
            <motion.div
              key="dates"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={SWAP}
            >
              <MonthField
                label="Started"
                value={form.startedOn}
                onChange={(v) => set("startedOn", v)}
                max={form.status === "read" && form.finishedOn ? form.finishedOn : now}
              />
              <AnimatePresence initial={false}>
                {form.status === "read" && (
                  <motion.div
                    key="finished"
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -12 }}
                    transition={SWAP}
                  >
                    <MonthField
                      label="Finished"
                      value={form.finishedOn}
                      onChange={(v) => set("finishedOn", v)}
                      min={form.startedOn || undefined}
                      max={now}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )}
        </AnimatePresence>
      </Section>

      <motion.div className="flex justify-end gap-2 pt-4 border-t border-subtle" {...rise(3)}>
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 rounded-lg border border-default bg-surface-raised text-sm hover:bg-surface-hover transition-colors"
        >
          {cancelLabel}
        </button>
        <button type="submit" disabled={busy} className={PRIMARY_BUTTON_CLASS}>
          {busy ? "…" : submitLabel}
        </button>
      </motion.div>
    </form>
  );
}
