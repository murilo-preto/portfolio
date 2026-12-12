import Link from "next/link";
import type { Drawn } from "@/lib/tarot/draw";
import type { LayoutPosition } from "@/lib/tarot/types";
import { cardSubtitle, toRoman } from "@/lib/tarot/deck";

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
      <div className="label text-[12px] text-sepia-label">
        {showIndex && `${toRoman(index + 1)} · `}
        {position.name} — {position.role}
      </div>

      <div>
        <h2 className="font-display text-[34px] font-semibold leading-[1.1]">{card.name}</h2>
        <div className="mt-1.5 text-[15px] text-sepia-soft">
          {card.arcana === "major" ? `${toRoman(card.number)} · ` : ""}
          {cardSubtitle(card)}
        </div>
      </div>

      <div
        className={`inline-flex w-fit items-center gap-2 rounded-sm px-3 py-1 text-[13px] uppercase tracking-[0.18em] ${
          reversed ? "bg-wine text-parchment" : "border border-frame text-sepia"
        }`}
      >
        <span aria-hidden="true">{reversed ? "↓" : "↑"}</span>
        {reversed ? "Invertida" : "Normal"}
      </div>

      <ul className="flex flex-wrap gap-1.5" aria-label="Palavras-chave">
        {shown.keywords.map((word) => (
          <li
            key={word}
            className={`rounded-full border px-3 py-0.5 text-[15px] ${
              reversed ? "border-wine/60 text-wine" : "border-frame"
            }`}
          >
            {word}
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-3 text-[17px] leading-[1.55]">
        {shown.meaning.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      <details className="group border-t border-line-paper pt-3.5">
        <summary className="label flex min-h-11 cursor-pointer list-none items-center justify-between text-[12px] text-sepia-label">
          {reversed ? "Na posição normal" : "Se viesse invertida"}
          <span className="transition-transform group-open:rotate-180" aria-hidden="true">
            ▾
          </span>
        </summary>
        <div className="flex flex-col gap-2 pb-1 text-[15px] leading-[1.5] text-[#4a3628]">
          <p className="italic">{other.keywords.join(" · ")}</p>
          {other.meaning.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </details>

      <div className="rounded bg-parchment-inset px-3.5 py-3 text-[15px] italic leading-[1.5]">
        <span className="not-italic text-sepia-label">Dica · </span>
        {position.hint}
      </div>

      <Link
        href={`/tarot/biblioteca/${card.id}`}
        target="_blank"
        className="text-[15px] text-wine underline-offset-4 hover:underline"
      >
        Ver na biblioteca →
      </Link>
    </article>
  );
}
