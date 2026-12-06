// Shared styling for the bookshelf's controls.

import { BookCheck } from "lucide-react";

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
