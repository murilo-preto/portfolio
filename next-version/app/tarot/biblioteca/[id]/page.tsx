import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CardFace } from "@/components/tarot/CardFace";
import { DECK, ELEMENT_LABEL, SUIT_LABEL, getCard, toRoman } from "@/lib/tarot/deck";
import type { Card, Orientation } from "@/lib/tarot/types";

type Params = Promise<{ id: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return DECK.map((card) => ({ id: card.id }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const card = getCard((await params).id);
  return { title: card?.name ?? "Carta" };
}

function facts(card: Card): [string, string][] {
  const rows: [string, string][] = [
    ["Arcano", card.arcana === "major" ? "Maior" : "Menor"],
    ["Número", card.arcana === "major" ? toRoman(card.number) : String(card.number)],
  ];
  if (card.suit) rows.push(["Naipe", SUIT_LABEL[card.suit]]);
  if (card.rank) rows.push(["Tipo", card.rank === "court" ? "Corte" : "Numeral"]);
  if (card.element) rows.push(["Elemento", ELEMENT_LABEL[card.element]]);
  return rows;
}

function OrientationColumn({
  title,
  orientation,
  reversed,
}: {
  title: string;
  orientation: Orientation;
  reversed: boolean;
}) {
  return (
    <section className="paper flex flex-col gap-4 rounded-md bg-parchment px-6 py-6 text-sepia shadow-[0_24px_50px_rgba(0,0,0,0.45)] sm:px-7">
      <h2
        className={`label flex items-center gap-2 text-[12px] ${reversed ? "text-wine" : "text-sepia-label"}`}
      >
        <span aria-hidden="true">{reversed ? "↓" : "↑"}</span>
        {title}
      </h2>
      <ul className="flex flex-wrap gap-1.5" aria-label="Palavras-chave">
        {orientation.keywords.map((word) => (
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
        {orientation.meaning.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
    </section>
  );
}

export default async function CardPage({ params }: { params: Params }) {
  const card = getCard((await params).id);
  if (!card) notFound();

  const index = DECK.indexOf(card);
  const prev = DECK[index - 1];
  const next = DECK[index + 1];

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 pb-16 pt-6 sm:px-10 sm:pt-8">
      <Link href="/tarot/biblioteca" className="w-fit text-[16px] text-gold hover:text-[#f0d4a0]">
        ← Biblioteca
      </Link>

      <div className="flex flex-col items-center gap-8 md:flex-row md:items-start">
        <div className="aspect-[19/32] w-[min(60vw,220px)] shrink-0">
          <CardFace card={card} />
        </div>

        <div className="flex w-full min-w-0 flex-col gap-6">
          <div>
            <h1 className="font-display text-[38px] font-semibold leading-[1.1] text-parchment sm:text-[44px]">
              {card.name}
            </h1>
            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
              {facts(card).map(([term, value]) => (
                <div key={term} className="flex flex-col gap-0.5">
                  <dt className="label text-[11px] text-sand">{term}</dt>
                  <dd className="text-[18px] text-parchment">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <OrientationColumn title="Normal" orientation={card.upright} reversed={false} />
            <OrientationColumn title="Invertida" orientation={card.reversed} reversed />
          </div>
        </div>
      </div>

      <nav className="flex justify-between gap-4 border-t border-line pt-5 text-[16px]" aria-label="Outras cartas">
        {prev ? (
          <Link href={`/tarot/biblioteca/${prev.id}`} className="text-sand hover:text-parchment">
            ← {prev.name}
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link href={`/tarot/biblioteca/${next.id}`} className="text-right text-sand hover:text-parchment">
            {next.name} →
          </Link>
        )}
      </nav>
    </main>
  );
}
