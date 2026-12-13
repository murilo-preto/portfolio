"use client";

import Link from "next/link";
import type { Card } from "@/lib/tarot/types";
import { CardFace } from "./CardFace";
import { useDeck } from "./useDeck";

/**
 * A card in a library grid, linked to its page. An illustrated deck's name
 * goes underneath; the typographic deck prints its own.
 */
export default function LibraryCard({
  card,
  className = "",
  style,
}: {
  card: Card;
  className?: string;
  style?: React.CSSProperties;
}) {
  const deck = useDeck();
  return (
    <li className={className} style={style}>
      <Link
        href={`/tarot/biblioteca/${card.id}`}
        style={{ aspectRatio: deck.aspect }}
        className="block rounded-[10px] transition-transform duration-300 hover:-translate-y-1.5 motion-reduce:hover:translate-y-0"
        aria-label={card.name}
      >
        <CardFace card={card} size="thumb" />
      </Link>
      {deck.illustrated && (
        <p className="mt-2 text-center text-small leading-tight text-sand" aria-hidden="true">
          {card.name}
        </p>
      )}
    </li>
  );
}
