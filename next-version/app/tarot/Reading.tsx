"use client";

import { useCallback, useState } from "react";
import { CardBack, CardFace } from "@/components/tarot/CardFace";
import DetailPanel from "@/components/tarot/DetailPanel";
import BottomSheet from "@/components/tarot/BottomSheet";
import CardChooser, { type Choice } from "@/components/tarot/CardChooser";
import { useDeck } from "@/components/tarot/useDeck";
import ExportReading from "@/components/tarot/ExportReading";
import {
  Field,
  Segmented,
  Select,
  primaryButton,
  quietButton,
  secondaryButton,
} from "@/components/tarot/Controls";
import Icon from "@/components/tarot/Icon";
import { Drape, PressedFern } from "@/components/tarot/Botanical";
import { DECK, getCard, toRoman } from "@/lib/tarot/deck";
import { draw, type Drawn } from "@/lib/tarot/draw";
import { DEFAULT_THREE_CARD_LAYOUT, LAYOUTS, getLayout } from "@/lib/tarot/layouts";
import type { Layout, LayoutPosition } from "@/lib/tarot/types";

type Phase = "setup" | "table";
type Mode = "random" | "choose";
type Size = "1" | "3";

const THREE_CARD_LAYOUTS = LAYOUTS.filter((layout) => layout.positions.length === 3);
const ONE_CARD_LAYOUT = getLayout("uma-carta")!;

/**
 * Card width, from the desk's own width (it is a size container) rather than
 * the viewport's, so a card fits whether or not the side panel is open: three
 * across must fit a phone without sideways scrolling.
 */
function slotStyle(layout: Layout, aspect: string): React.CSSProperties {
  const cols = Math.max(...layout.positions.map((p) => p.col));
  const width =
    cols === 1
      ? "min(210px, 56cqw)"
      : `min(190px, calc((100cqw - ${cols - 1} * var(--gap)) / ${cols}))`;
  return { width, aspectRatio: aspect };
}

/**
 * Two lines under every card: a phone may wrap a three-card label, and a
 * reversed card adds a line, so the row stays level and the desk keeps its height.
 */
const labelHeight = "min-h-[3em]";

/** A setting on a phone: its name on the left, its control on the right. */
const settingRow = "max-sm:flex-row max-sm:items-center max-sm:justify-between max-sm:gap-4";
/** Every choice one width on a phone, so the controls form a column. */
const settingChoice = "max-sm:w-[13.5rem]";

/** "II · Presente"; a phone drops the numeral, which the empty place shows. */
function PositionLabel({ layout, index }: { layout: Layout; index: number }) {
  const name = layout.positions[index].name;
  if (layout.positions.length === 1) return <>{name}</>;
  return (
    <>
      <span className="hidden sm:inline">{toRoman(index + 1)} · </span>
      {name}
    </>
  );
}

/**
 * The deal: every card leaves one pile at the centre of the desk and travels
 * to its place, angled as it leaves the hand.
 */
function dealStyle(layout: Layout, index: number): React.CSSProperties {
  const cols = Math.max(...layout.positions.map((p) => p.col));
  const fromCentre = (cols + 1) / 2 - layout.positions[index].col;
  return {
    animationDelay: `${index * 140}ms`,
    ["--deal-x" as string]: `calc(${fromCentre} * (100% + var(--gap)))`,
    ["--deal-r" as string]: `${index % 2 ? 5 : -5}deg`,
  };
}

/** The desk, and the positions on it placed by their grid coordinates. */
function Table({
  layout,
  children,
}: {
  layout: Layout;
  children: (position: LayoutPosition, index: number) => React.ReactNode;
}) {
  const cols = Math.max(...layout.positions.map((p) => p.col));
  return (
    <div className="relative">
      <div className="desk @container px-2.5 py-5 sm:px-8 sm:py-10">
        <div
          className="grid justify-center gap-[var(--gap)] [--gap:0.5rem] sm:[--gap:2rem]"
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
      </div>
      {/* Ivy round the desk's far corner: along its gilt border and down
          its side, clear of the cards. A phone's desk has no border to spare. */}
      <Drape run={150} drop={210} side="left" seed={12} sway={false} className="left-0 top-0 hidden sm:block" />
    </div>
  );
}

/** Desktop side panel while setting up: the layout's positions, as a study aid. */
function LayoutGuide({ layout }: { layout: Layout }) {
  return (
    <div className="relative flex flex-col gap-4 text-sepia">
      <div className="label text-sepia-label">Layout</div>
      <h2 className="font-display text-heading font-semibold">{layout.name}</h2>
      <p className="text-small text-sepia-soft">{layout.description}</p>
      <ol className="flex flex-col gap-3.5 border-t border-line-paper pt-4">
        {layout.positions.map((p, i) => (
          <li key={p.name} className="flex flex-col gap-1">
            <span className="label text-sepia-label">
              {layout.positions.length > 1 && `${toRoman(i + 1)} · `}
              {p.name} — {p.role}
            </span>
            <span className="text-small italic">{p.hint}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * The desktop panel is a fixed sheet of paper: one width, one height, pinned
 * beside the desk, whatever it holds. Only its contents change, and a long
 * meaning scrolls inside it, so pressing a button never makes it jump. The
 * fade at the foot says there is more below.
 */
const panelClass =
  "paper sticky top-[calc(var(--header-h)+1.5rem)] hidden h-[min(680px,calc(100dvh-var(--header-h)-3rem))] overflow-hidden rounded-md bg-parchment shadow-[0_24px_50px_rgba(0,0,0,0.5)] lg:block";
const panelScroll =
  "rise h-full overflow-y-auto px-7 pb-12 pt-7 [mask-image:linear-gradient(to_bottom,black_calc(100%-2.5rem),transparent)] [scrollbar-color:var(--color-line-paper)_transparent] [scrollbar-width:thin]";

export default function Reading() {
  const [phase, setPhase] = useState<Phase>("setup");
  const [size, setSize] = useState<Size>("3");
  const [threeId, setThreeId] = useState(DEFAULT_THREE_CARD_LAYOUT);
  const [mode, setMode] = useState<Mode>("random");
  const [useReversed, setUseReversed] = useState(true);
  const [question, setQuestion] = useState("");
  const [choices, setChoices] = useState<Choice[]>([]);
  /** The place whose card is being chosen, while the chooser is open. */
  const [picking, setPicking] = useState<number | null>(null);
  /** The phone's settings, folded until asked for. */
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [table, setTable] = useState<Drawn[]>([]);
  const [revealed, setRevealed] = useState<boolean[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dealKey, setDealKey] = useState(0);
  const [drawnAt, setDrawnAt] = useState<Date | null>(null);
  const deck = useDeck();

  const layout = size === "1" ? ONE_CARD_LAYOUT : getLayout(threeId)!;
  const count = layout.positions.length;
  const settingsSummary = [
    count === 1 ? "1 carta" : `${count} cartas`,
    mode === "random" ? "Sortear" : "Escolher",
    mode === "random" && (useReversed ? "com invertidas" : "sem invertidas"),
  ]
    .filter(Boolean)
    .join(" · ");
  const choiceAt = (i: number): Choice => choices[i] ?? { cardId: "", reversed: false };
  const chosenReady =
    mode === "random" || layout.positions.every((_, i) => choiceAt(i).cardId !== "");

  function setChoice(i: number, choice: Choice) {
    setChoices((prev) => {
      const next = layout.positions.map((_, j) => prev[j] ?? choiceAt(j));
      next[i] = choice;
      return next;
    });
  }

  /** A place on the desk was clicked: choose its card, whatever the mode was. */
  function openChooser(i: number) {
    setMode("choose");
    setPicking(i);
  }

  /** A card was picked: on to the next place still open, or done. */
  function choose(i: number, choice: Choice) {
    setChoice(i, choice);
    const open = layout.positions
      .map((_, j) => (i + 1 + j) % count)
      .find((j) => j !== i && !choiceAt(j).cardId);
    setPicking(open ?? null);
  }

  const closeChooser = useCallback(() => setPicking(null), []);

  /** Deal the cards. Chosen cards are already known, so they land face up. */
  function lay(cards: Drawn[], faceUp = false) {
    setTable(cards);
    setRevealed(cards.map(() => faceUp));
    setSelected(faceUp ? 0 : null);
    setSheetOpen(false);
    setDealKey((k) => k + 1);
    setDrawnAt(new Date());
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
        true,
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
    <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-4 pb-8 pt-6 sm:px-10 sm:pt-8 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
      <section className="flex min-w-0 flex-col gap-7">
        {phase === "setup" ? (
          <div key="setup" className="rise flex flex-col gap-7">
            {/* Phone: the settings fold away under one line that says what
                they are, so the desk is what you see; tap it to change them.
                Wider: always open, one row above the desk. */}
            <div className="-mt-3 flex flex-col sm:mt-0">
              <button
                type="button"
                onClick={() => setSettingsOpen((o) => !o)}
                aria-expanded={settingsOpen}
                aria-controls="tiragem-ajustes"
                className="group flex items-center justify-between gap-4 border-b border-line-soft py-3 text-left sm:hidden"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="sr-only">Ajustes da tiragem: </span>
                  <span className="truncate font-display text-ui text-parchment">
                    {count === 1 ? "Uma carta" : layout.name}
                  </span>
                  <span className="text-small text-sand">{settingsSummary}</span>
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line text-gold transition-colors group-hover:border-brass">
                  <Icon
                    name="chevron"
                    className={`h-4 w-4 transition-transform duration-300 motion-reduce:transition-none ${
                      settingsOpen ? "rotate-180" : ""
                    }`}
                  />
                </span>
              </button>

              {/* Folds by its rows' height; invisible while folded, so its
                  controls leave the tab order too. */}
              <div
                id="tiragem-ajustes"
                className={`grid transition-[grid-template-rows,visibility] duration-300 ease-out motion-reduce:transition-none sm:block ${
                  settingsOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr] max-sm:invisible"
                }`}
              >
                <div className="min-h-0 overflow-hidden max-sm:-mx-1 max-sm:px-1 sm:overflow-visible">
                  {/* Phone: a list of settings, each name facing its control, the
                      choices one width so they line up; the positions, which only
                      three cards have, open under Cartas at full width, since their
                      names are long. Wider: one row, in the order they are made. */}
                  <div className="flex flex-col divide-y divide-line-soft border-b border-line-soft sm:flex-row sm:flex-wrap sm:items-end sm:gap-4 sm:divide-y-0 sm:border-b-0">
                    <div className="flex flex-col gap-3 py-3 sm:contents">
                      <Field label="Cartas" className={settingRow}>
                        <Segmented<Size>
                          label="Número de cartas"
                          value={size}
                          onChange={setSize}
                          className={settingChoice}
                          options={[
                            { value: "1", label: "1" },
                            { value: "3", label: "3" },
                          ]}
                        />
                      </Field>
                      {size === "3" && (
                        <Field label="Posições" labelClassName="max-sm:hidden">
                          <Select
                            aria-label="Tema das posições"
                            value={threeId}
                            onChange={(e) => setThreeId(e.target.value)}
                            className="sm:w-[280px]"
                          >
                            {THREE_CARD_LAYOUTS.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.name}
                              </option>
                            ))}
                          </Select>
                        </Field>
                      )}
                    </div>
                    <Field label="Modo" className={`${settingRow} max-sm:py-3`}>
                      <Segmented<Mode>
                        label="Modo"
                        value={mode}
                        onChange={setMode}
                        className={settingChoice}
                        options={[
                          { value: "random", label: "Sortear" },
                          { value: "choose", label: "Escolher" },
                        ]}
                      />
                    </Field>
                    {mode === "random" && (
                      <Field label="Invertidas" className={`${settingRow} max-sm:py-3`}>
                        <Segmented<"yes" | "no">
                          label="Usar cartas invertidas"
                          value={useReversed ? "yes" : "no"}
                          onChange={(v) => setUseReversed(v === "yes")}
                          className={settingChoice}
                          options={[
                            { value: "yes", label: "Sim" },
                            { value: "no", label: "Não" },
                          ]}
                        />
                      </Field>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* The question is for the desk; a phone keeps the setup short. */}
            <label className="hidden flex-col gap-1.5 sm:flex">
              <span className="label text-sand">Sua pergunta</span>
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Opcional: o que você quer entender?"
                className="border-b border-line bg-transparent pb-2.5 pt-1.5 font-display text-voice italic text-parchment outline-none transition-colors placeholder:text-sand-dim focus:border-brass"
              />
            </label>

            <p className="-mt-3 text-small italic text-sand max-sm:hidden lg:hidden">{layout.description}</p>

            <Table layout={layout}>
              {(position, i) => (
                <>
                  {/* Every place is a button: clicking one chooses its card. */}
                  <button
                    type="button"
                    onClick={() => openChooser(i)}
                    aria-label={
                      mode === "choose" && choiceAt(i).cardId
                        ? `${position.name}: ${getCard(choiceAt(i).cardId)!.name}. Trocar carta`
                        : `Escolher carta para ${position.name}`
                    }
                    className="group rounded-[10px]"
                    style={slotStyle(layout, deck.aspect)}
                  >
                    {mode === "choose" && choiceAt(i).cardId ? (
                      // The lift on its own element: `rise` holds the inner one's transform.
                      <div className="h-full transition-transform duration-300 group-hover:-translate-y-1.5 motion-reduce:group-hover:translate-y-0">
                        <div key={choiceAt(i).cardId} className="rise h-full">
                          <CardFace card={getCard(choiceAt(i).cardId)!} reversed={choiceAt(i).reversed} />
                        </div>
                      </div>
                    ) : (
                      // An empty place on the desk, waiting for its card.
                      <div className="flex h-full flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-brass/40 bg-desk-deep/50 font-display text-heading text-brass/60 transition-colors duration-200 group-hover:border-brass/80 group-hover:text-brass">
                        {count > 1 ? toRoman(i + 1) : <Icon name="major" className="h-9 w-9" />}
                        <span className="label">Escolher</span>
                      </div>
                    )}
                  </button>
                  <span className={`label text-center text-sand ${labelHeight}`}>
                    <PositionLabel layout={layout} index={i} />
                  </span>
                  {mode === "choose" && (
                    <div style={{ width: slotStyle(layout, deck.aspect).width }}>
                      <Segmented<"up" | "down">
                        label={`Orientação para ${position.name}`}
                        value={choiceAt(i).reversed ? "down" : "up"}
                        onChange={(v) => setChoice(i, { ...choiceAt(i), reversed: v === "down" })}
                        className="[&_button]:px-1"
                        options={[
                          { value: "up", label: "Normal" },
                          { value: "down", label: "Invertida" },
                        ]}
                      />
                    </div>
                  )}
                </>
              )}
            </Table>

            <div className="flex justify-center">
              <button type="button" onClick={start} disabled={!chosenReady} className={primaryButton}>
                <Icon name={mode === "random" ? "shuffle" : "spread"} />
                {mode === "random" ? "Embaralhar e tirar" : "Pôr na mesa"}
              </button>
            </div>
          </div>
        ) : (
          <div key="table" className="rise flex flex-col gap-7">
            {/* A phone, which has no question, names the layout instead. */}
            <div className="flex flex-col justify-end gap-1.5 sm:min-h-[4.25rem]">
              <span className="label hidden text-sand sm:block">{layout.name}</span>
              <p className="font-display text-voice italic text-parchment sm:hidden">{layout.name}</p>
              {question.trim() ? (
                <p className="font-display text-voice italic text-parchment">“{question.trim()}”</p>
              ) : (
                <p className="hidden font-display text-voice italic text-sand sm:block">Sem pergunta: deixe as cartas falarem.</p>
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
                      data-face={isUp ? "up" : "down"}
                      aria-label={
                        isUp
                          ? `${position.name}: ${d.card.name}${d.reversed ? ", invertida" : ""}. Ver significado`
                          : `Revelar carta: ${position.name}`
                      }
                      className={`flip deal rounded-[10px] transition-shadow duration-300 ${
                        isSelected
                          ? "shadow-[0_0_0_2px_var(--color-gold)]"
                          : ""
                      }`}
                      style={{ ...slotStyle(layout, deck.aspect), ...dealStyle(layout, i) }}
                    >
                      <div className="flip-lift">
                        <div className="flip-inner" data-revealed={isUp}>
                          <div className="flip-face flip-back">
                            <CardBack />
                          </div>
                          <div className="flip-face flip-front">
                            <CardFace card={d.card} reversed={d.reversed} eager />
                          </div>
                        </div>
                      </div>
                    </button>
                    <span
                      className={`label text-center transition-colors ${labelHeight} ${
                        isSelected ? "text-parchment" : "text-sand"
                      }`}
                    >
                      <PositionLabel layout={layout} index={i} />
                      {isUp && d.reversed && (
                        <span className="rise mt-0.5 flex items-center justify-center gap-1 text-gold">
                          <Icon name="reversed" className="h-3 w-3" />
                          invertida
                        </span>
                      )}
                    </span>
                  </>
                );
              }}
            </Table>

            <div className="flex flex-wrap items-center justify-center gap-3">
              {revealed.some((r) => !r) && (
                <button type="button" onClick={revealAll} className={primaryButton}>
                  <Icon name="reveal" />
                  Revelar todas
                </button>
              )}
              <button type="button" onClick={again} className={secondaryButton}>
                <Icon name="shuffle" />
                Nova tiragem
              </button>
              <button type="button" onClick={() => setPhase("setup")} className={quietButton}>
                <Icon name="spread" />
                Trocar layout
              </button>
            </div>

            {revealed.some(Boolean) && (
              <p className="-mt-3 text-center text-small italic text-sand lg:hidden">
                Toque numa carta revelada para ler o significado.
              </p>
            )}

            {drawnAt && revealed.length > 0 && revealed.every(Boolean) && (
              <div className="rise">
                <ExportReading layout={layout} cards={table} question={question} date={drawnAt} />
              </div>
            )}
          </div>
        )}
      </section>

      <aside className={panelClass}>
        {/* Pressed into the paper itself, so it stays put as the contents change. */}
        <PressedFern className="absolute -bottom-14 -right-12 h-[220px] w-[140px] opacity-60" />
        {/* Keyed by what it shows, so each new content starts at its top. */}
        <div
          key={phase === "setup" ? `guide-${layout.id}` : selectedDetail ? `card-${selected}` : "prompt"}
          className={`relative ${panelScroll}`}
        >
          {phase === "setup" ? (
            <LayoutGuide layout={layout} />
          ) : selectedDetail ? (
            selectedDetail
          ) : (
            <div className="flex flex-col gap-3 text-sepia">
              <div className="label text-sepia-label">{layout.name}</div>
              <p className="font-display text-voice italic">
                Antes de virar cada carta, pense no que a posição pergunta.
              </p>
              <p className="text-small text-sepia-soft">Clique numa carta para revelá-la.</p>
            </div>
          )}
        </div>
      </aside>

      <CardChooser
        open={phase === "setup" && picking !== null}
        layout={layout}
        position={Math.min(picking ?? 0, count - 1)}
        choices={layout.positions.map((_, i) => choiceAt(i))}
        onPosition={setPicking}
        onChange={setChoice}
        onChoose={choose}
        onClose={closeChooser}
      />

      <BottomSheet
        open={sheetOpen && selectedDetail !== null}
        onClose={closeSheet}
        label="Significado da carta"
      >
        {selectedDetail}
      </BottomSheet>
    </div>
  );
}
