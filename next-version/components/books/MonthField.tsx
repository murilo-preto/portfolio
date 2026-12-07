"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { formatMonth, monthOf } from "./model";

const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString(undefined, { month: "short" }),
);

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM" for a year and a 1-based month, the form compared against min and max. */
const key = (year: number, month: number) => `${year}-${pad(month)}`;

/**
 * A reading date picked to the month, not the day: nobody remembers the day
 * they started a book. The value stays a full YYYY-MM-DD for Flask, landing on
 * the 1st, and "Just the year" lands on January.
 *
 * `min` and `max` are full dates too; months outside them are disabled. When
 * the month picked is `min`'s own month, the value is `min` itself rather than
 * the 1st, so a book finished the month it was started on the 17th isn't
 * refused as finished before it began.
 *
 * Opens inline under the field rather than as a popover: the panels scroll, and
 * would clip one. It grows open, and the months slide sideways with the year.
 */

const SPRING = { type: "spring", stiffness: 420, damping: 36 } as const;

const slide = {
  enter: (dir: number) => ({ x: dir * 28, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir * -28, opacity: 0 }),
};
export function MonthField({
  label,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const picked = monthOf(value);
  const fallbackYear = Number((max || new Date().toISOString()).slice(0, 4));
  const [year, setYearState] = useState(picked?.year ?? fallbackYear);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  // The year box while it's being typed in; it only moves the months at four digits.
  const [draft, setDraft] = useState<string | null>(null);
  // Which way the months slide: +1 to a later year, -1 to an earlier one.
  const [dir, setDir] = useState(0);
  function setYear(next: number) {
    setDir(Math.sign(next - year));
    setYearState(next);
  }

  const minKey = min ? min.slice(0, 7) : null;
  const maxKey = max ? max.slice(0, 7) : null;
  const minYear = minKey ? Number(minKey.slice(0, 4)) : 1900;
  const maxYear = maxKey ? Number(maxKey.slice(0, 4)) : 2100;
  const outside = (k: string) => (minKey != null && k < minKey) || (maxKey != null && k > maxKey);

  function pick(month: number) {
    const k = key(year, month);
    // Untouched month keeps its stored day; a new month lands on the 1st.
    if (picked && key(picked.year, picked.month) === k) onChange(value);
    else if (min && k === minKey) onChange(min);
    else onChange(`${k}-01`);
    // Long enough to see the highlight slide onto the month before it folds away.
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 220);
  }

  function toggle() {
    clearTimeout(closeTimer.current);
    if (!open) {
      setDir(0);
      setYearState(picked?.year ?? Math.min(Math.max(fallbackYear, minYear), maxYear));
    }
    setOpen((o) => !o);
  }

  // January may be out of range (a book started in March and finished the same
  // year); then the year alone means the earliest month that is allowed.
  const yearOnlyMonth = Array.from({ length: 12 }, (_, i) => i + 1).find(
    (m) => !outside(key(year, m)),
  );

  return (
    <div className="flex flex-col gap-1">
      <span id={`${id}-label`} className="text-xs text-muted">
        {label}
      </span>
      <div className="relative">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={`${id}-panel`}
          aria-labelledby={`${id}-label ${id}-value`}
          className={
            "w-full flex items-center gap-2 pl-3 pr-9 py-2 rounded-lg border text-sm text-left " +
            "bg-surface-raised transition-colors focus:outline-none focus-visible:ring-2 " +
            "focus-visible:ring-neutral-400 " +
            (open ? "border-[var(--color-strong)]" : "border-strong hover:bg-surface-hover")
          }
        >
          <CalendarDays size={14} className="text-dim shrink-0" aria-hidden="true" />
          <span className="relative flex-1 min-w-0 overflow-hidden">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={picked ? formatMonth(value) : ""}
                id={`${id}-value`}
                className={`block truncate ${picked ? "" : "text-dim"}`}
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -10, opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                {picked ? formatMonth(value) : "Not set"}
              </motion.span>
            </AnimatePresence>
          </span>
        </button>
        <AnimatePresence>
          {picked && (
          <motion.button
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.6 }}
            transition={{ duration: 0.15 }}
            type="button"
            onClick={() => {
              onChange("");
              clearTimeout(closeTimer.current);
              setOpen(false);
            }}
            aria-label={`Clear ${label.toLowerCase()}`}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-dim hover:text-primary hover:bg-surface-hover transition-colors"
          >
            <X size={13} />
          </motion.button>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="panel"
          id={`${id}-panel`}
          role="group"
          aria-label={`${label}: month and year`}
          className="overflow-hidden"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={SPRING}
        >
        <motion.div
          className="mt-1 rounded-xl border border-default bg-surface-inset p-2.5 space-y-2 origin-top"
          initial={{ scale: 0.97, y: -6 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ scale: 0.97, y: -6 }}
          transition={SPRING}
        >
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setYear(year - 1)}
              disabled={year <= minYear}
              aria-label="Previous year"
              className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface-hover transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <ChevronLeft size={15} />
            </button>
            <input
              value={draft ?? year}
              onChange={(e) => {
                const text = e.target.value.replace(/\D/g, "").slice(0, 4);
                setDraft(text);
                if (text.length === 4) setYear(Number(text));
              }}
              onBlur={() => setDraft(null)}
              inputMode="numeric"
              aria-label="Year"
              className="w-16 text-center text-sm font-semibold tabular-nums bg-transparent rounded-md focus:outline-none focus:ring-2 focus:ring-neutral-400"
            />
            <button
              type="button"
              onClick={() => setYear(year + 1)}
              disabled={year >= maxYear}
              aria-label="Next year"
              className="p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface-hover transition-colors disabled:opacity-30 disabled:hover:bg-transparent"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="relative overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={year}
            custom={dir}
            variants={slide}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
            className="grid grid-cols-4 gap-1"
          >
            {MONTHS.map((name, i) => {
              const k = key(year, i + 1);
              const active = picked != null && key(picked.year, picked.month) === k;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => pick(i + 1)}
                  disabled={outside(k)}
                  aria-pressed={active}
                  className={
                    "relative py-1.5 rounded-md text-xs font-medium transition-colors disabled:opacity-30 disabled:cursor-not-allowed " +
                    (active
                      ? "text-invert-fg"
                      : "text-secondary hover:bg-surface-hover hover:text-primary disabled:hover:bg-transparent")
                  }
                >
                  {active && (
                    <motion.span
                      layoutId={`${id}-month`}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-md bg-invert"
                      transition={SPRING}
                    />
                  )}
                  <span className="relative">{name}</span>
                </button>
              );
            })}
          </motion.div>
          </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => yearOnlyMonth && pick(yearOnlyMonth)}
            disabled={yearOnlyMonth == null}
            className="w-full py-1.5 rounded-md text-xs text-muted border border-dashed border-default hover:text-primary hover:bg-surface-hover transition-colors disabled:opacity-30"
          >
            Just {year}
          </button>
        </motion.div>
        </motion.div>
      )}
      </AnimatePresence>
    </div>
  );
}
