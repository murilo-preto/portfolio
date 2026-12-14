import Link from "next/link";
import { Laurel, PottedFern } from "./Botanical";

/** The foot of every page: a rule as a shelf, a potted fern standing on it, laurel at its centre. */
export default function TarotFooter() {
  return (
    <footer className="mx-auto w-full max-w-[1200px] px-4 pb-10 pt-28 sm:px-10">
      <div className="mx-auto flex max-w-[520px] flex-col items-center gap-4">
        <div className="relative flex w-full items-center gap-4" aria-hidden="true">
          <span className="h-px flex-1 bg-line" />
          <Laurel className="h-5 w-20 shrink-0" />
          <span className="h-px flex-1 bg-line" />
          {/* Its foot on the line, at the shelf's left end. */}
          <PottedFern className="absolute bottom-1/2 -left-12 h-[100px] sm:-left-6 sm:h-[124px]" />
        </div>
        <p className="text-center font-display text-ui italic text-sand">
          Estudos à luz de vela ·{" "}
          <Link href="/tarot#sobre" className="underline-offset-4 hover:text-parchment hover:underline">
            sobre
          </Link>
        </p>
      </div>
    </footer>
  );
}
