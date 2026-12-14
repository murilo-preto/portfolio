"use client";

import type { Card } from "@/lib/tarot/types";
import { rankFor, type Score } from "@/lib/tarot/quiz";
import { PressedFern } from "./Botanical";
import { primaryButton, secondaryButton } from "./Controls";
import Icon from "./Icon";
import LibraryCard from "./LibraryCard";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="label text-sepia-label">{label}</dt>
      <dd className="font-display text-heading font-semibold">{value}</dd>
    </div>
  );
}

/** The end of a round: how it went, and the cards to go back to. */
export default function QuizSummary({
  score,
  total,
  max,
  missed,
  onAgain,
  onSettings,
}: {
  score: Score;
  total: number;
  max: number;
  missed: Card[];
  onAgain: () => void;
  onSettings: () => void;
}) {
  return (
    <div className="flex flex-col gap-12">
      <article
        aria-labelledby="jogo-resultado"
        className="rise paper relative mx-auto flex w-full max-w-[760px] flex-col gap-6 overflow-hidden rounded-md bg-parchment px-6 py-8 text-prose text-sepia shadow-[0_24px_50px_rgba(0,0,0,0.5)] sm:px-10 sm:py-10"
      >
        <PressedFern className="absolute -right-4 -top-12 h-[170px] w-[110px] rotate-[200deg] sm:-top-8 sm:right-4 sm:h-[220px] sm:w-[140px]" />
        <div className="relative flex flex-col gap-1">
          <span className="label text-sepia-label">Fim da rodada</span>
          <h2 id="jogo-resultado" tabIndex={-1} className="font-display text-title font-semibold outline-none">
            {rankFor(score.points, max)}
          </h2>
        </div>
        <dl className="relative grid grid-cols-3 gap-4 border-t border-line-paper pt-5">
          <Stat label="Pontos" value={`${score.points}`} />
          <Stat label="Acertos" value={`${score.correct} de ${total}`} />
          <Stat label="Sequência" value={`${score.bestStreak}`} />
        </dl>
        <p className="relative font-display text-voice italic">
          {missed.length === 0
            ? "Nenhum erro. As cartas reconhecem você."
            : "As cartas abaixo pedem mais uma leitura."}
        </p>
        <div className="relative flex flex-wrap gap-3">
          <button type="button" onClick={onAgain} className={primaryButton}>
            <Icon name="shuffle" className="h-5 w-5" />
            Jogar de novo
          </button>
          <button type="button" onClick={onSettings} className={secondaryButton}>
            Mudar ajustes
          </button>
        </div>
      </article>

      {missed.length > 0 && (
        <section aria-labelledby="jogo-rever" className="flex flex-col gap-6">
          <h3 id="jogo-rever" className="font-display text-heading font-semibold text-parchment">
            Para rever
          </h3>
          <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 sm:gap-6 md:grid-cols-5 lg:grid-cols-6">
            {missed.map((card, i) => (
              <LibraryCard
                key={card.id}
                card={card}
                className="rise"
                style={{ animationDelay: `${Math.min(i, 18) * 25}ms` }}
              />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
