import type { Suit } from "@/lib/tarot/types";

// Engraving-style line marks for the four suits, drawn on a 24-unit grid.
const PATHS: Record<Suit, React.ReactNode> = {
  cups: (
    <>
      <path d="M6 3h12c0 5.5-2.6 8.5-6 8.5S6 8.5 6 3z" />
      <path d="M12 11.5v6.5M9.5 18h5M7.5 21h9" />
    </>
  ),
  swords: (
    <>
      <path d="M12 1.5l2 3v11h-4v-11z" />
      <path d="M6.5 15.5h11M12 15.5v5" />
      <circle cx="12" cy="21.6" r="1" />
    </>
  ),
  wands: (
    <>
      <path d="M8.5 22.5L15.5 1.5" />
      <path d="M13.6 7.2c2-1.2 3.8-.8 4.6.6-1.9 1-3.6.9-4.6-.6z" />
      <path d="M10.6 14.2c-2-1.2-3.8-.8-4.6.6 1.9 1 3.6.9 4.6-.6z" />
    </>
  ),
  pentacles: (
    <>
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 4.5l4.4 13.5L4.9 9.7h14.2L7.6 18z" />
    </>
  ),
};

export default function SuitIcon({
  suit,
  className,
  strokeWidth = 1.4,
}: {
  suit: Suit;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {PATHS[suit]}
    </svg>
  );
}
