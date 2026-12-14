"use client";

import { useEffect, useReducer, useRef } from "react";
import Link from "next/link";
import { CardFace } from "@/components/tarot/CardFace";
import { Field, Segmented, primaryButton } from "@/components/tarot/Controls";
import Icon from "@/components/tarot/Icon";
import { FilterRadios } from "@/components/tarot/LibraryFilters";
import QuizChoice, { type ChoiceState } from "@/components/tarot/QuizChoice";
import QuizSummary from "@/components/tarot/QuizSummary";
import { useDeck } from "@/components/tarot/useDeck";
import { useFit } from "@/components/tarot/useFit";
import { aspectValue } from "@/lib/tarot/fit";
import { ELEMENT_LABEL, SUIT_ELEMENT, SUIT_LABEL, cardNumeral } from "@/lib/tarot/deck";
import {
  EMPTY_SCORE,
  ORIENTATION_LABEL,
  SHORT_ROUND,
  buildRound,
  maxPoints,
  pointsFor,
  scopeCards,
  scoreAnswer,
  type Question,
  type RoundSettings,
  type Score,
} from "@/lib/tarot/quiz";
import type { Card, Element } from "@/lib/tarot/types";

// A round goes setup → playing → summary. While playing, `picked` is null
// until the question is answered; then the answer shows and Próxima moves on.
// Nothing outlives the page: a round is this state and no more.

type State =
  | { phase: "setup"; settings: RoundSettings }
  | {
      phase: "playing";
      settings: RoundSettings;
      questions: Question[];
      index: number;
      picked: number | null;
      score: Score;
      missed: Card[];
    }
  | { phase: "summary"; settings: RoundSettings; total: number; score: Score; missed: Card[] };

type Action =
  | { type: "settings"; settings: RoundSettings }
  | { type: "start"; questions: Question[] }
  | { type: "pick"; index: number }
  | { type: "next" }
  | { type: "setup" };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "settings":
      return state.phase === "setup" ? { ...state, settings: action.settings } : state;
    case "start":
      return {
        phase: "playing",
        settings: state.settings,
        questions: action.questions,
        index: 0,
        picked: null,
        score: EMPTY_SCORE,
        missed: [],
      };
    case "pick": {
      if (state.phase !== "playing" || state.picked !== null) return state;
      const question = state.questions[state.index];
      const correct = action.index === question.answerIndex;
      return {
        ...state,
        picked: action.index,
        score: scoreAnswer(state.score, correct),
        missed: correct ? state.missed : [...state.missed, question.card],
      };
    }
    case "next": {
      if (state.phase !== "playing" || state.picked === null) return state;
      if (state.index + 1 < state.questions.length) {
        return { ...state, index: state.index + 1, picked: null };
      }
      return {
        phase: "summary",
        settings: state.settings,
        total: state.questions.length,
        score: state.score,
        missed: state.missed,
      };
    }
    case "setup":
      return { phase: "setup", settings: state.settings };
  }
}

const INITIAL: State = {
  phase: "setup",
  settings: { scope: "all", length: SHORT_ROUND, useReversed: true },
};

function Setup({
  settings,
  onChange,
  onStart,
}: {
  settings: RoundSettings;
  onChange: (settings: RoundSettings) => void;
  onStart: () => void;
}) {
  const inScope = scopeCards(settings.scope).length;
  const long = settings.length > SHORT_ROUND;
  return (
    <div className="desk rise flex flex-col gap-6 px-5 py-6 sm:px-8 sm:py-8">
      <Field label="Cartas">
        <FilterRadios
          label="Cartas da rodada"
          filter={settings.scope}
          onFilter={(scope) =>
            // A long round follows the scope: every card in it.
            onChange({ ...settings, scope, length: long ? scopeCards(scope).length : SHORT_ROUND })
          }
        />
      </Field>
      <div className="flex flex-col gap-6 sm:flex-row sm:flex-wrap sm:items-end sm:gap-4">
        <Field label="Rodada">
          <Segmented<"short" | "long">
            label="Duração da rodada"
            value={long ? "long" : "short"}
            onChange={(v) => onChange({ ...settings, length: v === "long" ? inScope : SHORT_ROUND })}
            options={[
              { value: "short", label: `${SHORT_ROUND} perguntas` },
              { value: "long", label: `Todas as ${inScope}` },
            ]}
          />
        </Field>
        <Field label="Invertidas">
          <Segmented<"yes" | "no">
            label="Perguntar pelo sentido invertido"
            value={settings.useReversed ? "yes" : "no"}
            onChange={(v) => onChange({ ...settings, useReversed: v === "yes" })}
            options={[
              { value: "yes", label: "Sim" },
              { value: "no", label: "Não" },
            ]}
          />
        </Field>
        <button type="button" onClick={onStart} className={`${primaryButton} sm:ml-auto`}>
          Começar
          <Icon name="arrowRight" className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}

function Keywords({ keywords }: { keywords: string[] }) {
  return (
    <p className="font-display text-voice italic text-parchment">{keywords.join(" · ")}</p>
  );
}

/** The keywords a question shows, with their orientation when it matters. */
function Shown({ question, useReversed }: { question: Question; useReversed: boolean }) {
  const { card, reversed, kind } = question;
  if (kind !== "keywords-to-card" && kind !== "orientation") return null;
  const keywords = (reversed ? card.reversed : card.upright).keywords;
  return (
    <div className="flex flex-col gap-1">
      {/* With reversals on, these may be either meaning: say which, unless
          which is the question. */}
      {kind === "keywords-to-card" && useReversed && (
        <span className="label flex items-center gap-1.5 text-sand">
          <Icon name={reversed ? "reversed" : "upright"} className="h-4 w-4" />
          {reversed ? ORIENTATION_LABEL.reversed : ORIENTATION_LABEL.upright}
        </span>
      )}
      <Keywords keywords={keywords} />
    </div>
  );
}

/** Room under each choice card for its key and, in an illustrated deck, its name. */
const CARD_LABEL = 28;
const CARD_GAP = 16;

/**
 * The part of the desk the cards fill: the choices, when they are cards, or
 * the card the question is about. Its cards take the room the text leaves,
 * and give some back when the answer's note appears below.
 */
function CardArea({
  question,
  picked,
  onPick,
}: {
  question: Question;
  picked: number | null;
  onPick: (index: number) => void;
}) {
  const deck = useDeck();
  const aspect = aspectValue(deck.aspect);
  const cards = question.choices[0]?.type === "card";
  const [fitRef, fit] = useFit<HTMLDivElement>(
    cards
      ? { count: question.choices.length, aspect, gap: CARD_GAP, below: CARD_LABEL, maxWidth: 210, inset: 10 }
      : { count: 1, aspect, gap: 0, maxWidth: 260, inset: 2 },
  );
  // Width follows the room, gliding rather than jumping as it changes.
  const sized = fit.glide ? "transition-[width] duration-300 ease-out motion-reduce:transition-none" : "";

  return (
    <div ref={fitRef} className="flex min-h-0 flex-1 items-center justify-center">
      {cards ? (
        <div
          role="group"
          aria-labelledby="jogo-pergunta"
          className="grid justify-center"
          style={{ gridTemplateColumns: `repeat(${fit.cols}, auto)`, gap: CARD_GAP }}
        >
          {question.choices.map((choice, i) => (
            <QuizChoice
              key={choice.id}
              choice={choice}
              index={i}
              state={choiceState(i, picked, question.answerIndex)}
              onPick={() => onPick(i)}
              width={fit.width}
              className={sized}
            />
          ))}
        </div>
      ) : (
        // The card asked about. Upright for "direita ou invertida", whatever
        // the answer: the face must not give it away.
        <div className={sized} style={{ width: fit.width, aspectRatio: deck.aspect }}>
          <CardFace
            card={question.card}
            reversed={question.kind === "card-to-keywords" && question.reversed}
            eager
          />
        </div>
      )}
    </div>
  );
}

/** Água and Terra take "da"; Ar and Fogo, "do". */
const FEMININE = new Set<Element>(["water", "earth"]);

/**
 * The note on an answered question: right or not, what the card is, one line
 * of it, the way to its page, and the way on. Kept short, so it fits on the
 * screen with the question.
 */
function Feedback({
  question,
  correct,
  points,
  last,
  onNext,
  nextRef,
}: {
  question: Question;
  correct: boolean;
  points: number;
  last: boolean;
  onNext: () => void;
  nextRef: React.Ref<HTMLButtonElement>;
}) {
  const { card, reversed } = question;
  const orientation = reversed ? card.reversed : card.upright;
  let fact: string;
  if (question.kind === "attribute") {
    fact = card.suit
      ? `${SUIT_LABEL[card.suit]} é o naipe ${FEMININE.has(SUIT_ELEMENT[card.suit]) ? "da" : "do"} ${ELEMENT_LABEL[SUIT_ELEMENT[card.suit]]}.`
      : `${card.name} é o arcano ${cardNumeral(card)}.`;
  } else {
    fact = orientation.meaning[0].split(/(?<=[.!?])\s/)[0];
  }
  const verdict = correct ? `Isso mesmo. +${points}` : "Não foi dessa vez.";
  // One wrapping row: the verdict, the card, then the link and Próxima. On a
  // short phone it closes up into a strip, the verdict and the card's name
  // beside Próxima, so the question keeps the room it needs above it.
  return (
    <div className="rise paper flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md bg-parchment px-4 py-3 text-sepia shadow-[0_24px_50px_rgba(0,0,0,0.5)] sm:gap-y-3 sm:px-6 sm:py-5">
      <div className="flex basis-full flex-col max-lg:short:flex-1 max-lg:short:basis-0">
        <p className="font-display text-voice italic">{verdict}</p>
        <p className="hidden font-display text-ui font-semibold max-lg:short:block">{card.name}</p>
      </div>
      <div className="flex basis-full flex-col gap-1 border-t border-line-paper pt-2 max-lg:short:hidden sm:pt-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-display text-voice font-semibold sm:text-heading">{card.name}</h3>
          {question.kind !== "attribute" && (
            <span className="label shrink-0 text-sepia-label">
              {reversed ? ORIENTATION_LABEL.reversed : ORIENTATION_LABEL.upright}
            </span>
          )}
        </div>
        <p className="text-small sm:text-prose">{fact}</p>
      </div>
      {/* A new tab, so the round is still here to come back to. */}
      <Link
        href={`/tarot/biblioteca/${card.id}`}
        target="_blank"
        className="inline-flex items-center gap-1.5 text-small text-wine underline underline-offset-4 max-lg:short:hidden"
      >
        Ver na biblioteca
        <Icon name="arrowOut" className="h-4 w-4" />
        <span className="sr-only">(abre em nova aba)</span>
      </Link>
      <button ref={nextRef} type="button" onClick={onNext} className={`${primaryButton} ml-auto`}>
        {last ? "Ver resultado" : "Próxima"}
        <Icon name="arrowRight" className="h-5 w-5" />
      </button>
    </div>
  );
}

function choiceState(index: number, picked: number | null, answer: number): ChoiceState {
  if (picked === null) return "open";
  if (index === answer) return "right";
  if (index === picked) return "wrong";
  return "rest";
}

function Playing({
  state,
  onPick,
  onNext,
  onQuit,
}: {
  state: Extract<State, { phase: "playing" }>;
  onPick: (index: number) => void;
  onNext: () => void;
  onQuit: () => void;
}) {
  const { questions, index, picked, score, settings } = state;
  const question = questions[index];
  const answered = picked !== null;
  const correct = picked === question.answerIndex;
  const last = index + 1 === questions.length;
  const promptRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  // A new question takes focus to its prompt, so a screen reader reads it;
  // an answer takes it to Próxima, so Enter moves on. Everything is on the
  // screen already, so focus never scrolls.
  useEffect(() => {
    promptRef.current?.focus({ preventScroll: true });
  }, [index]);
  useEffect(() => {
    if (answered) nextRef.current?.focus({ preventScroll: true });
  }, [answered]);

  // Number keys pick a choice while the question is open.
  useEffect(() => {
    if (answered) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= question.choices.length) {
        e.preventDefault();
        onPick(n - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answered, question, onPick]);

  const cardChoices = question.choices[0]?.type === "card";
  const showsCard = question.kind === "card-to-keywords" || question.kind === "orientation";
  const buttons =
    question.choices.length === 2 || question.kind === "attribute"
      ? "grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3"
      : "flex flex-col gap-2 sm:gap-3";

  return (
    // The stage: exactly the window below the header, so the question, its
    // choices and the note on the answer are always seen together. Wide
    // screens put the note beside the desk; narrow ones, under it.
    <div className="flex h-[calc(100dvh-var(--header-h))] min-h-[400px] flex-col gap-3 py-3 sm:gap-4 sm:py-5 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[minmax(0,1fr)] lg:gap-6">
      <h1 className="sr-only">Jogo</h1>
      <div className="desk flex min-h-0 flex-1 flex-col gap-3 px-4 py-4 max-lg:short:gap-2 max-lg:short:py-3 sm:gap-5 sm:px-8 sm:py-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4 whitespace-nowrap">
            <span className="flex items-center gap-1">
              {/* The way out: on a phone the header, and its links, step
                  aside during a round. */}
              <button
                type="button"
                onClick={onQuit}
                aria-label="Encerrar a rodada"
                title="Encerrar a rodada"
                className="-ml-2 flex h-9 w-9 items-center justify-center rounded text-sand transition-colors hover:text-parchment"
              >
                <Icon name="close" className="h-4 w-4" />
              </button>
              <span className="label text-sand">
                <span className="max-sm:hidden">Pergunta </span>
                {index + 1} de {questions.length}
              </span>
            </span>
            <span className="label flex items-baseline gap-3 text-sand sm:gap-4">
              {score.streak >= 2 && <span className="text-gold">Sequência {score.streak}</span>}
              <span>{score.points} pontos</span>
            </span>
          </div>
          <div className="h-px bg-line" aria-hidden="true">
            <div
              className="h-px bg-brass transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${((index + (answered ? 1 : 0)) / questions.length) * 100}%` }}
            />
          </div>
        </div>

        {/* Keyed by the question, so each one rises in afresh. */}
        <div key={index} className="rise flex min-h-0 flex-1 flex-col gap-3 max-lg:short:gap-2 sm:gap-5">
          <h2
            id="jogo-pergunta"
            ref={promptRef}
            tabIndex={-1}
            className="font-display text-voice font-semibold text-parchment outline-none sm:text-heading"
          >
            {question.prompt}
          </h2>
          <Shown question={question} useReversed={settings.useReversed} />
          {cardChoices || showsCard ? (
            <CardArea question={question} picked={picked} onPick={onPick} />
          ) : (
            <div className="flex-1" />
          )}
          {!cardChoices && (
            <div role="group" aria-labelledby="jogo-pergunta" className={buttons}>
              {question.choices.map((choice, i) => (
                <QuizChoice
                  key={choice.id}
                  choice={choice}
                  index={i}
                  state={choiceState(i, picked, question.answerIndex)}
                  onPick={() => onPick(i)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* The verdict alone is announced; the rest is there to read. */}
      <p aria-live="polite" className="sr-only">
        {answered ? (correct ? "Certo." : "Errado.") : ""}
      </p>
      <div className="shrink-0 lg:flex lg:min-h-0 lg:flex-col">
        {answered ? (
          <Feedback
            question={question}
            correct={correct}
            points={pointsFor(score.streak - 1)}
            last={last}
            onNext={onNext}
            nextRef={nextRef}
          />
        ) : (
          // Wide screens hold the note's place, so the desk does not move.
          <div className="hidden flex-col gap-2 rounded-md border border-dashed border-line px-6 py-5 lg:flex">
            <p className="font-display text-voice italic text-sand">Escolha uma resposta.</p>
            <p className="text-small text-sand-dim">As teclas 1 a {question.choices.length} também respondem, e Enter segue adiante.</p>
          </div>
        )}
      </div>
    </div>
  );
}

/** The page's title, over the settings and the result; hidden in play. */
function Intro() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="font-display text-title font-semibold text-parchment">Jogo</h1>
      <p className="font-display text-voice italic text-sand">
        Teste o que você já sabe das cartas, uma pergunta de cada vez.
      </p>
    </div>
  );
}

export default function Quiz() {
  const [state, dispatch] = useReducer(reducer, INITIAL);

  // The round is drawn on the click, not on render, so the server's HTML and
  // the browser's agree.
  const start = () => dispatch({ type: "start", questions: buildRound(state.settings) });

  // A new phase (the round, its result, the settings again) starts at the
  // top of the page, where its stage is.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
    // Marks the page in play, which on a phone hides its chrome (tarot.css).
    document.documentElement.toggleAttribute("data-playing", state.phase === "playing");
    if (state.phase === "summary") document.getElementById("jogo-resultado")?.focus({ preventScroll: true });
  }, [state.phase]);
  // Leaving the page mid-round gives the next page its header back.
  useEffect(() => () => document.documentElement.removeAttribute("data-playing"), []);

  if (state.phase === "playing") {
    return (
      <Playing
        state={state}
        onPick={(index) => dispatch({ type: "pick", index })}
        onNext={() => dispatch({ type: "next" })}
        onQuit={() => dispatch({ type: "setup" })}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6 pb-16 pt-6 sm:pt-8">
      <Intro />
      {state.phase === "setup" ? (
        <Setup
          settings={state.settings}
          onChange={(settings) => dispatch({ type: "settings", settings })}
          onStart={start}
        />
      ) : (
        <QuizSummary
          score={state.score}
          total={state.total}
          max={maxPoints(state.total)}
          missed={state.missed}
          onAgain={start}
          onSettings={() => dispatch({ type: "setup" })}
        />
      )}
    </div>
  );
}
