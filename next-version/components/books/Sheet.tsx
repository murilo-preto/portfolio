"use client";

import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { X } from "lucide-react";

/**
 * A centred panel over a dimmed page, for the bookshelf's series and book
 * views. Not a native <dialog>: a dialog sits in the top layer, where
 * framer-motion's shared layout (the cover growing from the grid into the
 * panel) can't animate into it.
 *
 * The panel carries `.floating` as the direct child of a `fixed` overlay, so
 * Glass frosts it like a modal (globals.css). Mount it at page level, never
 * inside a card: Glass's backdrop-filter would trap the fixed overlay.
 */
export function Sheet({
  label,
  onClose,
  children,
  wide = false,
}: {
  label: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  // Read through a ref so a parent's new arrow function each render doesn't
  // re-run the effect below, which would steal focus back on every keystroke.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    // Focus goes back where it came from only for a keyboard user. After a
    // click, handing it back would leave the clicked book in its keyboard
    // state (lifted, details showing) once the panel closes.
    const previous = document.activeElement as HTMLElement | null;
    const restore = previous?.matches(":focus-visible") ?? false;
    // A child's autoFocus (the add panel's search box) has already run: keep it.
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus();
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (restore) previous?.focus?.();
    };
  }, []);

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6 bg-black/55"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`floating relative w-full ${wide ? "sm:max-w-4xl" : "sm:max-w-2xl"} max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-subtle bg-surface shadow-2xl outline-none`}
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 34 }}
      >
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 p-1.5 rounded-lg text-muted hover:text-primary hover:bg-surface-hover transition-colors"
        >
          <X size={18} />
        </button>
        {children}
      </motion.div>
    </motion.div>
  );
}
