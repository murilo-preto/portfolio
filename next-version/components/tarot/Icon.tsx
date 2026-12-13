// The section's interface marks, drawn like SuitIcon: thin engraved lines on
// a 24-unit grid, round caps, no fills. One set, so an arrow in a button and
// an arrow in a link are the same arrow. Sized in em, so an icon follows the
// text it sits in.

const PATHS = {
  arrowLeft: <path d="M19.5 12h-15M10.5 6l-6 6 6 6" />,
  arrowRight: <path d="M4.5 12h15M13.5 6l6 6-6 6" />,
  /** Opens elsewhere: a new tab. */
  arrowOut: <path d="M7 17 17 7M9 7h8v8" />,
  upright: <path d="M12 19.5v-15M6 10.5l6-6 6 6" />,
  reversed: <path d="M12 4.5v15M6 13.5l6 6 6-6" />,
  chevron: <path d="m6.5 9.5 5.5 5.5 5.5-5.5" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="m15 15 5 5" />
    </>
  ),
  shuffle: (
    <path d="M3.5 7.5h2.6c4.8 0 6.6 9 11.4 9h3M3.5 16.5h2.6c1.6 0 2.8-1 3.7-2.4M14.2 9.9c.9-1.4 2.1-2.4 3.7-2.4h2.6M18 5l2.5 2.5L18 10M18 14l2.5 2.5L18 19" />
  ),
  /** Turn the cards over. */
  reveal: (
    <>
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  /** A spread: three cards side by side. */
  spread: (
    <>
      <rect x="2.5" y="6" width="5.4" height="12" rx="1" />
      <rect x="9.3" y="6" width="5.4" height="12" rx="1" />
      <rect x="16.1" y="6" width="5.4" height="12" rx="1" />
    </>
  ),
  /** A deck: one card over another. */
  deck: (
    <>
      <rect x="8.5" y="3.5" width="10" height="15" rx="1.5" />
      <path d="M5.5 6.5v12.5A1.5 1.5 0 0 0 7 20.5h8.5" />
    </>
  ),
  /** The Major Arcana: the sun of the typographic face, beside the suit marks. */
  major: (
    <>
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
    </>
  ),
  download: <path d="M12 4v11.5M7 10.5l5 5 5-5M5 20h14" />,
  print: (
    <>
      <path d="M7 9V4h10v5M7 17H4.5V9h15v8H17" />
      <path d="M7 13.5h10V20H7z" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export default function Icon({
  name,
  className = "h-[1.1em] w-[1.1em]",
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}
