"use client";

// Shared styling for the bookshelf's controls.

import { BookCheck } from "lucide-react";
import { useId } from "react";
import { motion } from "framer-motion";
import type { BookStatus } from "@/lib/types";
import { SECTIONS, STATUS_LABELS } from "./model";

export const INPUT_CLASS =
  "px-3 py-2 rounded-lg border border-strong bg-surface-raised text-sm " +
  "focus:outline-none focus:ring-2 focus:ring-neutral-400";

export const GHOST_BUTTON_CLASS =
  "text-xs px-2.5 py-1.5 rounded-lg border border-default bg-surface-raised " +
  "hover:bg-surface-hover transition-colors disabled:opacity-40 " +
  "disabled:cursor-not-allowed";

export const PRIMARY_BUTTON_CLASS =
  "px-4 py-2 rounded-lg bg-invert text-invert-fg text-sm font-medium " +
  "disabled:opacity-50 hover:opacity-90 transition-opacity";

/** The words for a book that is in the user's Calibre library. */
export const IN_CALIBRE = "In your Calibre library";

/**
 * A mark in a cover's top corner for a book in the user's Calibre library.
 * Its parent must be positioned. Dark glass over the image, the way the
 * covers' own scrim is, so it reads on any cover in every theme.
 */
export function CalibreBadge({ small = false }: { small?: boolean }) {
  return (
    <span
      role="img"
      aria-label={IN_CALIBRE}
      title={IN_CALIBRE}
      className={
        "absolute top-1.5 right-1.5 grid place-items-center rounded-full " +
        "bg-black/55 text-white/90 ring-1 ring-white/20 backdrop-blur-sm " +
        "shadow-[0_1px_3px_rgb(0_0_0/0.35)] " +
        (small ? "size-5" : "size-6")
      }
    >
      <BookCheck size={small ? 11 : 13} strokeWidth={2} aria-hidden="true" />
    </span>
  );
}

export function Field({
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

/** Which shelf the book is on, as three segments; the current one is filled. */
export function ShelfSwitch({
  value,
  disabled,
  onChange,
}: {
  value: BookStatus;
  disabled?: boolean;
  onChange: (status: BookStatus) => void;
}) {
  // Each switch slides its own pill: the detail panel's and the form's must not
  // trade one between them.
  const pillId = `shelf-pill-${useId()}`;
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
              "relative px-3 py-1 rounded-md text-xs font-medium transition-colors disabled:opacity-50 " +
              (active ? "text-invert-fg" : "text-muted hover:text-primary hover:bg-surface-hover")
            }
          >
            {active && (
              <motion.span
                layoutId={pillId}
                aria-hidden="true"
                className="absolute inset-0 rounded-md bg-invert shadow-sm"
                transition={{ type: "spring", stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">{STATUS_LABELS[s.status]}</span>
          </button>
        );
      })}
    </div>
  );
}
