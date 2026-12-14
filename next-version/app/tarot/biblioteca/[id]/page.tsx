import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LaurelRule } from "@/components/tarot/Botanical";
import { CardFigure } from "@/components/tarot/CardFace";
import Icon from "@/components/tarot/Icon";
import LibraryCard from "@/components/tarot/LibraryCard";
import SuitIcon from "@/components/tarot/SuitIcon";
import {
  DECK,
  ELEMENT_LABEL,
  SUIT_LABEL,
  getCard,
  numerologicalReduction,
  siblingCards,
  toRoman,
} from "@/lib/tarot/deck";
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

/**
 * The card's facts as a library index card tucked into the page's paper:
 * ruled, headed by a wine rule with its place in the deck, punched at the
 * foot for the drawer's rod, the paper beneath showing through the hole.
 */
function IndexCard({ card, place }: { card: Card; place: number }) {
  return (
    <div className="paper relative w-full rounded-sm bg-parchment-inset px-4 pb-9 pt-3.5 text-sepia shadow-(--card-shadow)">
      <div className="flex items-baseline justify-between gap-4 border-b-2 border-wine/70 pb-1.5">
        <span className="label text-sepia-label">Ficha</span>
        <span className="label text-sepia-label lining-nums">
          nº {place} de {DECK.length}
        </span>
      </div>
      <dl className="ruled grid grid-cols-[auto_1fr] items-baseline gap-x-5">
        {facts(card).map(([term, value, suit]) => (
          <div key={term} className="contents">
            <dt className="label text-sepia-label">{term}</dt>
            <dd className="flex items-baseline gap-1.5 text-prose text-sepia">
              {suit && <SuitIcon suit={suit} className="h-[1.1em] w-[1.1em] self-center text-wine" />}
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <span
        className="absolute bottom-3 left-1/2 h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-parchment shadow-[inset_0_1px_2px_rgba(42,31,23,0.45)]"
        aria-hidden="true"
      />
    </div>
  );
}

/** Why the cards beside this one are its siblings. */
function siblingsNote(card: Card): string {
  if (card.arcana === "minor") return "A mesma carta nos outros naipes.";
  return `Os Arcanos cujo número se reduz a ${numerologicalReduction(card.number)}.`;
}

/** A link to the card before or after, with its face in miniature. */
function NeighbourLink({ card, direction }: { card: Card; direction: "prev" | "next" }) {
  const next = direction === "next";
  return (
    <Link
      href={`/tarot/biblioteca/${card.id}`}
      className={`group flex min-w-0 items-center gap-3 text-sand hover:text-parchment ${next ? "flex-row-reverse text-right" : ""}`}
    >
      <Icon
        name={next ? "arrowRight" : "arrowLeft"}
        className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
          next ? "group-hover:translate-x-0.5" : "group-hover:-translate-x-0.5"
        }`}
      />
      <CardFigure
        card={card}
        size="thumb"
        className="w-11 shrink-0 transition-transform duration-300 group-hover:-translate-y-1 motion-reduce:group-hover:translate-y-0 sm:w-14"
      />
      <span className="min-w-0">{card.name}</span>
    </Link>
  );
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
  const siblings = siblingCards(card);

  return (
    <main className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 pb-8 pt-6 sm:px-10 sm:pt-8">
      <Link
        href="/tarot#biblioteca"
        className="group inline-flex w-fit items-center gap-2 text-ui text-gold hover:text-gold-bright"
      >
        <Icon name="arrowLeft" className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
        Biblioteca
      </Link>

      {/* Three sheets of paper: the card itself (name, face, index card), then its
          two readings side by side. Narrower, the readings stack beside the
          card; on a phone everything is one column, in that order. */}
      <div
        key={card.id}
        className="rise grid gap-6 md:grid-cols-[17rem_minmax(0,1fr)] md:gap-x-6 lg:grid-cols-[17rem_minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-6"
      >
        <div className="paper on-paper flex min-w-0 flex-col gap-6 self-start rounded-md bg-parchment px-5 py-6 text-sepia shadow-[0_24px_50px_rgba(0,0,0,0.45)] md:row-span-2 lg:row-span-1">
          <h1 className="font-display text-title font-semibold">{card.name}</h1>
          <CardFigure card={card} eager className="w-[min(60vw,220px)] self-center md:w-full" />
          <IndexCard card={card} place={index + 1} />
        </div>

        <OrientationColumn title="Normal" orientation={card.upright} reversed={false} />
        <OrientationColumn title="Invertida" orientation={card.reversed} reversed />
      </div>

      {siblings.length > 0 && (
        <section aria-labelledby="irmas" className="flex flex-col gap-6">
          <LaurelRule />
          <div className="flex flex-col gap-1">
            <h2 id="irmas" className="label text-sand">
              Cartas irmãs
            </h2>
            <p className="font-display text-voice italic text-parchment">{siblingsNote(card)}</p>
          </div>
          <ul className="flex gap-2.5 sm:gap-6">
            {siblings.map((sibling) => (
              <LibraryCard key={sibling.id} card={sibling} className="w-[min(27vw,9rem)] shrink-0" />
            ))}
          </ul>
        </section>
      )}

      <nav className="border-t border-line pt-5" aria-label="Outras cartas">
        <div className="flex justify-between gap-4 text-ui">
          {prev ? <NeighbourLink card={prev} direction="prev" /> : <span />}
          {next && <NeighbourLink card={next} direction="next" />}
        </div>
      </nav>
    </main>
  );
}
