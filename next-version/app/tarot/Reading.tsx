"use client";

import { useCallback, useState } from "react";
import { CardBack, CardFace } from "@/components/tarot/CardFace";
import DetailPanel from "@/components/tarot/DetailPanel";
import BottomSheet from "@/components/tarot/BottomSheet";
import { Segmented, Toggle, primaryButton, secondaryButton } from "@/components/tarot/Controls";
import { DECK, SUITS, SUIT_LABEL, getCard, toRoman } from "@/lib/tarot/deck";
import { draw, type Drawn } from "@/lib/tarot/draw";
import { DEFAULT_THREE_CARD_LAYOUT, LAYOUTS, getLayout } from "@/lib/tarot/layouts";
import type { Layout, LayoutPosition } from "@/lib/tarot/types";

type Phase = "setup" | "table";
type Mode = "random" | "choose";
type Size = "1" | "3";

interface Choice {
  cardId: string;
  reversed: boolean;
}

const THREE_CARD_LAYOUTS = LAYOUTS.filter((layout) => layout.positions.length === 3);
const ONE_CARD_LAYOUT = getLayout("uma-carta")!;

/** Card width: three must fit across a phone without sideways scrolling. */
function slotWidth(count: number): string {
  return count === 1
    ? "w-[min(56vw,210px)]"
    : "w-[calc((100vw-3.5rem)/3)] sm:w-[calc((100vw-9rem)/3)] max-w-[190px]";
}

/** On a phone a three-card label may wrap; reserve two lines so the row stays level. */
function labelHeight(count: number): string {
  return count > 1 ? "min-h-[2.9em] sm:min-h-0" : "";
}

function positionLabel(layout: Layout, index: number): string {
  const name = layout.positions[index].name;
  return layout.positions.length > 1 ? `${toRoman(index + 1)} · ${name}` : name;
}

/** The table: positions placed by their grid coordinates. */
function Table({
  layout,
  children,
}: {
  layout: Layout;
  children: (position: LayoutPosition, index: number) => React.ReactNode;
}) {
  const cols = Math.max(...layout.positions.map((p) => p.col));
  return (
    <div
      className="grid justify-center gap-3 py-4 sm:gap-8 sm:py-6"
      style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}
    >
      {layout.positions.map((position, i) => (
        <div
          key={`${layout.id}-${i}`}
          className="flex flex-col items-center gap-3"
          style={{ gridRow: position.row, gridColumn: position.col }}
        >
          {children(position, i)}
        </div>
      ))}
    </div>
  );
}

function CardPicker({
  position,
  choice,
  takenIds,
  onChange,
}: {
  position: LayoutPosition;
  choice: Choice;
  takenIds: Set<string>;
  onChange: (choice: Choice) => void;
}) {
  const majors = DECK.filter((c) => c.arcana === "major");
  return (
    <div className="flex w-full flex-col gap-2">
      <select
        aria-label={`Carta para ${position.name}`}
        value={choice.cardId}
        onChange={(e) => onChange({ ...choice, cardId: e.target.value })}
        className="min-h-11 w-full rounded border border-line bg-leather-deep px-2 text-[15px] text-parchment"
      >
        <option value="">Escolher…</option>
        <optgroup label="Arcanos Maiores">
          {majors.map((c) => (
            <option key={c.id} value={c.id} disabled={takenIds.has(c.id)}>
              {toRoman(c.number)} · {c.name}
            </option>
          ))}
        </optgroup>
        {SUITS.map((suit) => (
          <optgroup key={suit} label={SUIT_LABEL[suit]}>
            {DECK.filter((c) => c.suit === suit).map((c) => (
              <option key={c.id} value={c.id} disabled={takenIds.has(c.id)}>
                {c.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <div
        role="radiogroup"
        aria-label={`Orientação para ${position.name}`}
        className="flex overflow-hidden rounded border border-line text-[14px]"
      >
        {[false, true].map((reversed) => (
          <button
            key={String(reversed)}
            type="button"
            role="radio"
            aria-checked={choice.reversed === reversed}
            onClick={() => onChange({ ...choice, reversed })}
            className={`min-h-11 flex-1 px-1 ${
              choice.reversed === reversed ? "bg-[#3a2a1d] text-[#f0e4cb]" : "text-sand"
            }`}
          >
            {reversed ? "Invertida" : "Normal"}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Desktop side panel while setting up: the layout's positions, as a study aid. */
function LayoutGuide({ layout }: { layout: Layout }) {
  return (
    <div className="flex flex-col gap-4 text-sepia">
      <div className="label text-[12px] text-sepia-label">Layout</div>
      <h2 className="font-display text-[30px] font-semibold leading-[1.1]">{layout.name}</h2>
      <p className="text-[16px] text-sepia-soft">{layout.description}</p>
      <ol className="flex flex-col gap-3.5 border-t border-line-paper pt-4">
        {layout.positions.map((p, i) => (
          <li key={p.name} className="flex flex-col gap-1">
            <span className="label text-[12px] text-sepia-label">
              {layout.positions.length > 1 && `${toRoman(i + 1)} · `}
              {p.name} — {p.role}
            </span>
            <span className="text-[15px] italic leading-[1.45]">{p.hint}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const panelClass =
  "paper rounded-md bg-parchment px-7 pb-8 pt-7 shadow-[0_24px_50px_rgba(0,0,0,0.5)]";

export default function Reading() {
  const [phase, setPhase] = useState<Phase>("setup");
  const [size, setSize] = useState<Size>("3");
  const [threeId, setThreeId] = useState(DEFAULT_THREE_CARD_LAYOUT);
  const [mode, setMode] = useState<Mode>("random");
  const [useReversed, setUseReversed] = useState(true);
  const [question, setQuestion] = useState("");
  const [choices, setChoices] = useState<Choice[]>([]);

  const [table, setTable] = useState<Drawn[]>([]);
  const [revealed, setRevealed] = useState<boolean[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dealKey, setDealKey] = useState(0);

  const layout = size === "1" ? ONE_CARD_LAYOUT : getLayout(threeId)!;
  const count = layout.positions.length;
  const choiceAt = (i: number): Choice => choices[i] ?? { cardId: "", reversed: false };
  const chosenReady =
    mode === "random" || layout.positions.every((_, i) => choiceAt(i).cardId !== "");

  function lay(cards: Drawn[]) {
    setTable(cards);
    setRevealed(cards.map(() => false));
    setSelected(null);
    setSheetOpen(false);
    setDealKey((k) => k + 1);
    setPhase("table");
  }

  function start() {
    if (mode === "random") {
      lay(draw(DECK, count, useReversed));
    } else {
      lay(
        layout.positions.map((_, i) => {
          const c = choiceAt(i);
          return { card: getCard(c.cardId)!, reversed: c.reversed };
        }),
      );
    }
  }

  function again() {
    if (mode === "random") lay(draw(DECK, count, useReversed));
    else setPhase("setup");
  }

  function tapCard(i: number) {
    if (!revealed[i]) {
      setRevealed((r) => r.map((v, j) => (j === i ? true : v)));
      setSelected(i);
    } else {
      setSelected(i);
      setSheetOpen(true);
    }
  }

  function revealAll() {
    setRevealed((r) => r.map(() => true));
    setSelected((s) => s ?? 0);
  }

  const closeSheet = useCallback(() => setSheetOpen(false), []);

  const selectedDetail =
    selected !== null && revealed[selected] && table[selected] ? (
      <DetailPanel
        drawn={table[selected]}
        position={layout.positions[selected]}
        index={selected}
        showIndex={count > 1}
      />
    ) : null;

  return (
    <main className="mx-auto flex max-w-[1200px] flex-wrap items-start gap-8 px-4 pb-16 pt-6 sm:px-10 sm:pt-8">
      <section className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        {phase === "setup" ? (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Segmented<Size>
                label="Número de cartas"
                value={size}
                onChange={setSize}
                options={[
                  { value: "1", label: "1 carta" },
                  { value: "3", label: "3 cartas" },
                ]}
              />
              {size === "3" && (
                <select
                  aria-label="Tema das posições"
                  value={threeId}
                  onChange={(e) => setThreeId(e.target.value)}
                  className="min-h-11 rounded border border-line bg-ink px-3 text-base text-parchment"
                >
                  {THREE_CARD_LAYOUTS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
              )}
              <Segmented<Mode>
                label="Modo"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "random", label: "Sortear" },
                  { value: "choose", label: "Escolher" },
                ]}
              />
              {mode === "random" && (
                <Toggle checked={useReversed} onChange={setUseReversed}>
                  Usar invertidas
                </Toggle>
              )}
            </div>

            <p className="text-[15px] italic text-sand lg:hidden">{layout.description}</p>

            <label className="flex flex-col gap-2">
              <span className="label text-sand">Sua pergunta</span>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Opcional: o que você quer entender?"
                className="border-b border-line bg-transparent pb-2.5 pt-1.5 font-display text-[22px] italic text-parchment outline-none placeholder:text-[#8f7e66] focus:border-brass sm:text-[24px]"
              />
            </label>

            <Table layout={layout}>
              {(position, i) => (
                <>
                  <div className={`${slotWidth(count)} aspect-[19/32] opacity-60`}>
                    {mode === "choose" && choiceAt(i).cardId ? (
                      <CardFace card={getCard(choiceAt(i).cardId)!} reversed={choiceAt(i).reversed} />
                    ) : (
                      <CardBack />
                    )}
                  </div>
                  <span className={`label text-center text-[11px] text-sand sm:text-[13px] ${labelHeight(count)}`}>
                    {positionLabel(layout, i)}
                  </span>
                  {mode === "choose" && (
                    <div className={slotWidth(count)}>
                      <CardPicker
                        position={position}
                        choice={choiceAt(i)}
                        takenIds={
                          new Set(
                            layout.positions
                              .map((_, j) => (j === i ? "" : choiceAt(j).cardId))
                              .filter(Boolean),
                          )
                        }
                        onChange={(c) =>
                          setChoices((prev) => {
                            const next = layout.positions.map((_, j) => prev[j] ?? choiceAt(j));
                            next[i] = c;
                            return next;
                          })
                        }
                      />
                    </div>
                  )}
                </>
              )}
            </Table>

            <div className="flex flex-wrap justify-center gap-3">
              <button type="button" onClick={start} disabled={!chosenReady} className={primaryButton}>
                {mode === "random" ? "Embaralhar e tirar" : "Pôr na mesa"}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1.5">
              <span className="label text-sand">{layout.name}</span>
              {question.trim() && (
                <p className="font-display text-[22px] italic text-parchment sm:text-[26px]">
                  “{question.trim()}”
                </p>
              )}
            </div>

            <Table layout={layout} key={dealKey}>
              {(position, i) => {
                const d = table[i];
                const isUp = revealed[i];
                const isSelected = selected === i && isUp;
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => tapCard(i)}
                      aria-label={
                        isUp
                          ? `${position.name}: ${d.card.name}${d.reversed ? ", invertida" : ""}. Ver significado`
                          : `Revelar carta: ${position.name}`
                      }
                      className={`flip deal ${slotWidth(count)} aspect-[19/32] rounded-[10px] transition-shadow ${
                        isSelected
                          ? "shadow-[0_0_0_2px_var(--color-gold),0_0_36px_rgba(226,160,80,0.35)]"
                          : ""
                      }`}
                      style={{ animationDelay: `${i * 120}ms` }}
                    >
                      <div className="flip-inner" data-revealed={isUp}>
                        <div className="flip-face flip-back">
                          <CardBack />
                        </div>
                        <div className="flip-face flip-front">
                          <CardFace card={d.card} reversed={d.reversed} />
                        </div>
                      </div>
                    </button>
                    <span
                      className={`label text-center text-[11px] sm:text-[13px] ${labelHeight(count)} ${
                        isSelected ? "text-parchment" : "text-sand"
                      }`}
                    >
                      {positionLabel(layout, i)}
                      {isUp && d.reversed && <span className="block text-gold">invertida</span>}
                    </span>
                  </>
                );
              }}
            </Table>

            <div className="flex flex-wrap justify-center gap-3">
              {revealed.some((r) => !r) && (
                <button type="button" onClick={revealAll} className={primaryButton}>
                  Revelar todas
                </button>
              )}
              <button type="button" onClick={again} className={secondaryButton}>
                Nova tiragem
              </button>
              <button type="button" onClick={() => setPhase("setup")} className={secondaryButton}>
                Trocar layout
              </button>
            </div>

            {revealed.some(Boolean) && (
              <p className="text-center text-[15px] italic text-sand lg:hidden">
                Toque numa carta revelada para ler o significado.
              </p>
            )}
          </>
        )}
      </section>

      <aside className={`${panelClass} sticky top-6 hidden max-w-[400px] flex-[1_1_340px] lg:block`}>
        {phase === "setup" ? (
          <LayoutGuide layout={layout} />
        ) : selectedDetail ? (
          <div key={selected} className="rise">
            {selectedDetail}
          </div>
        ) : (
          <div className="flex flex-col gap-3 text-sepia">
            <div className="label text-[12px] text-sepia-label">{layout.name}</div>
            <p className="font-display text-[24px] italic leading-[1.25]">
              Antes de virar cada carta, pense no que a posição pergunta.
            </p>
            <p className="text-[15px] text-sepia-soft">Clique numa carta para revelá-la.</p>
          </div>
        )}
      </aside>

      <BottomSheet
        open={sheetOpen && selectedDetail !== null}
        onClose={closeSheet}
        label="Significado da carta"
      >
        {selectedDetail}
      </BottomSheet>
    </main>
  );
}
