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
      <path d="M8.4 21.8L14.6 2.4L16.6 3.1L10.4 22.5Z" />
      <path d="M14.6 8.6C16.6 6.6 19.4 6.4 20.6 7.8C18.8 9.6 16.4 10 14.6 8.6Z" />
      <path d="M11.1 15.4C9.1 13.4 6.3 13.2 5.1 14.6C6.9 16.4 9.3 16.8 11.1 15.4Z" />
      <path d="M13.2 4.6L11.8 3.6" />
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
  style,
}: {
  suit: Suit;
  className?: string;
  strokeWidth?: number;
  style?: React.CSSProperties;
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
      style={style}
      aria-hidden="true"
    >
      {PATHS[suit]}
    </svg>
  );
}
