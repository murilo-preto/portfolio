import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CardFigure } from "@/components/tarot/CardFace";
import Icon from "@/components/tarot/Icon";
import SuitIcon from "@/components/tarot/SuitIcon";
import { DECK, ELEMENT_LABEL, SUIT_LABEL, getCard, toRoman } from "@/lib/tarot/deck";
import type { Card, Orientation, Suit } from "@/lib/tarot/types";

type Params = Promise<{ id: string }>;

export const dynamicParams = false;

export function generateStaticParams() {
  return DECK.map((card) => ({ id: card.id }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const card = getCard((await params).id);
  return { title: card?.name ?? "Carta" };
}

type Fact = [term: string, value: string, suit?: Suit];

function facts(card: Card): Fact[] {
  const rows: Fact[] = [
    ["Arcano", card.arcana === "major" ? "Maior" : "Menor"],
    ["Número", card.arcana === "major" ? toRoman(card.number) : String(card.number)],
  ];
  if (card.suit) rows.push(["Naipe", SUIT_LABEL[card.suit], card.suit]);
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
        className={`label flex items-center gap-2 ${reversed ? "text-wine" : "text-sepia-label"}`}
      >
        <Icon name={reversed ? "reversed" : "upright"} className="h-3.5 w-3.5" />
        {title}
      </h2>
      <ul className="flex flex-wrap gap-1.5" aria-label="Palavras-chave">
        {orientation.keywords.map((word) => (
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
    <main className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 pb-8 pt-6 sm:px-10 sm:pt-8">
      <Link
        href="/tarot/biblioteca"
        className="group inline-flex w-fit items-center gap-2 text-ui text-gold hover:text-gold-bright"
      >
        <Icon name="arrowLeft" className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
        Biblioteca
      </Link>

      <div key={card.id} className="rise flex flex-col items-center gap-8 md:flex-row md:items-start">
        <CardFigure card={card} eager className="w-[min(60vw,220px)] shrink-0" />

        <div className="flex w-full min-w-0 flex-col gap-6">
          <div>
            <h1 className="font-display text-title font-semibold text-parchment">{card.name}</h1>
            <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
              {facts(card).map(([term, value, suit]) => (
                <div key={term} className="flex flex-col gap-0.5">
                  <dt className="label text-sand">{term}</dt>
                  <dd className="flex items-center gap-1.5 text-prose text-parchment">
                    {suit && <SuitIcon suit={suit} className="h-[1.1em] w-[1.1em] text-gold" />}
                    {value}
                  </dd>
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

      <nav className="border-t border-line pt-5" aria-label="Outras cartas">
        <div className="flex justify-between gap-4 text-ui">
          {prev ? (
            <Link
              href={`/tarot/biblioteca/${prev.id}`}
              className="group inline-flex items-center gap-2 text-sand hover:text-parchment"
            >
              <Icon name="arrowLeft" className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
              {prev.name}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link
              href={`/tarot/biblioteca/${next.id}`}
              className="group inline-flex items-center gap-2 text-right text-sand hover:text-parchment"
            >
              {next.name}
              <Icon name="arrowRight" className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
          )}
        </div>
      </nav>
    </main>
  );
}
