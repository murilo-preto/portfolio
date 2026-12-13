import Link from "next/link";
import type { Drawn } from "@/lib/tarot/draw";
import type { LayoutPosition } from "@/lib/tarot/types";
import { cardSubtitle, toRoman } from "@/lib/tarot/deck";
import Icon from "./Icon";

/** Everything the reader needs about one revealed card in its position. */
export default function DetailPanel({
  drawn,
  position,
  index,
  showIndex,
}: {
  drawn: Drawn;
  position: LayoutPosition;
  index: number;
  showIndex: boolean;
}) {
  const { card, reversed } = drawn;
  const shown = reversed ? card.reversed : card.upright;
  const other = reversed ? card.upright : card.reversed;

  return (
    <article className="flex flex-col gap-4 text-sepia">
      <div className="label text-sepia-label">
        {showIndex && `${toRoman(index + 1)} · `}
        {position.name} — {position.role}
      </div>

      <div>
        <h2 className="font-display text-heading font-semibold">{card.name}</h2>
        <div className="mt-1.5 text-small text-sepia-soft">
          {card.arcana === "major" ? `${toRoman(card.number)} · ` : ""}
          {cardSubtitle(card)}
        </div>
      </div>

      <div
        className={`label inline-flex w-fit items-center gap-2 rounded-sm border px-3 py-1 ${
          reversed ? "border-wine bg-wine text-parchment" : "border-frame text-sepia"
        }`}
      >
        <Icon name={reversed ? "reversed" : "upright"} className="h-3.5 w-3.5" />
        {reversed ? "Invertida" : "Normal"}
      </div>

      <ul className="flex flex-wrap gap-1.5" aria-label="Palavras-chave">
        {shown.keywords.map((word) => (
          <li
            key={word}
            className={`rounded-full border px-3 py-0.5 text-small ${
              reversed ? "border-wine/60 text-wine" : "border-frame"
            }`}
          >
            {word}
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-3 text-prose">
        {shown.meaning.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      <details className="group border-t border-line-paper pt-3.5">
        <summary className="label flex min-h-11 cursor-pointer list-none items-center justify-between text-sepia-label hover:text-sepia [&::-webkit-details-marker]:hidden">
          {reversed ? "Na posição normal" : "Se viesse invertida"}
          <Icon name="chevron" className="h-4 w-4 transition-transform duration-300 group-open:rotate-180" />
        </summary>
        <div className="flex flex-col gap-2 pb-1 text-small text-sepia-mid group-open:animate-[rise_300ms_ease-out]">
          <p className="italic">{other.keywords.join(" · ")}</p>
          {other.meaning.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </details>

      <div className="rounded bg-parchment-inset px-3.5 py-3 text-small italic">
        <span className="not-italic text-sepia-label">Dica · </span>
        {position.hint}
      </div>

      <Link
        href={`/tarot/biblioteca/${card.id}`}
        target="_blank"
        className="inline-flex w-fit items-center gap-1.5 text-small text-wine underline-offset-4 hover:underline"
      >
        Ver na biblioteca
        <Icon name="arrowOut" className="h-3.5 w-3.5" />
        <span className="sr-only">(abre em outra aba)</span>
      </Link>
    </article>
  );
}
