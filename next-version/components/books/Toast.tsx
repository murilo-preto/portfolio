"use client";

import { useEffect, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, AlertCircle, X } from "lucide-react";

export type ToastMessage = { kind: "success" | "error"; text: string; id: number };

/** How long each kind stays up. An error stays longer, and can be read at leisure. */
const LIFETIME_MS = { success: 4000, error: 8000 };

/**
 * The bookshelf's one-line notices, floating at the bottom of the screen and
 * gone on their own. `.floating` frosts it in Glass. Mount it at page level,
 * never inside a card: a card's backdrop-filter would trap the fixed position.
 *
 * The live region is always mounted, so a screen reader hears each new text.
 */
export function Toast({
  message,
  onDismiss,
}: {
  message: ToastMessage | null;
  onDismiss: () => void;
}) {
  // Read through a ref: the parent's onDismiss is a fresh arrow each render,
  // and the clock should restart only for a new message.
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  });

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => dismissRef.current(), LIFETIME_MS[message.kind]);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 sm:bottom-6 z-[60] flex justify-center px-4"
    >
      <AnimatePresence>
        {message && (
          <motion.div
            key={message.id}
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            className={
              "floating pointer-events-auto flex items-center gap-2.5 max-w-md " +
              "rounded-xl border bg-surface px-3.5 py-2.5 text-sm shadow-lg " +
              (message.kind === "success" ? "border-success-line" : "border-danger-line")
            }
          >
            {message.kind === "success" ? (
              <CheckCircle2 size={16} className="shrink-0 text-success" aria-hidden="true" />
            ) : (
              <AlertCircle size={16} className="shrink-0 text-danger" aria-hidden="true" />
            )}
            <span className="min-w-0">{message.text}</span>
            <button
              onClick={onDismiss}
              aria-label="Dismiss"
              className="shrink-0 -mr-1 p-1 rounded-md text-muted hover:text-primary hover:bg-surface-hover transition-colors"
            >
              <X size={14} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
