// The greenery of the reading room, drawn as SVG and generated rather than
// traced, so each plant is a few parameters. Every plant rests on something
// on the page, never on the edge of the screen: ivy lies along a rule or the
// desk's border and drapes over its end, a fern grows from a pot standing on
// a rule, laurel marks the centre of a rule, and a frond is pressed into the
// paper. All decorative: aria-hidden, and never in the way of a pointer.
//
// Geometry is computed once per set of parameters and rounded, so the server
// and the browser write the same numbers and hydration never trips on a last
// decimal.

const r = (n: number) => Math.round(n * 100) / 100;

/** Small deterministic PRNG, so a seed always grows the same plant. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LEAF_FILLS = ["var(--color-ivy)", "var(--color-ivy-lit)", "var(--color-ivy-deep)"];

/* ── Ivy over an edge ────────────────────────────────────────────────────── */

/** A heart-shaped leaf, base at the origin, tip up the -y axis, 18 units long. */
const HEART =
  "M0 0C-1.6-1-4-.3-5.6-2.4-7.8-5.6-4.6-12.4 0-18 4.6-12.4 7.8-5.6 5.6-2.4 4-.3 1.6-1 0 0Z";
/** One half darkened, so each leaf has a fold. */
const HEART_SHADE = "M0 0C1.6-1 4-.3 5.6-2.4 7.8-5.6 4.6-12.4 0-18 .5-11 .3-5 0 0Z";
const HEART_VEINS =
  "M0-.5Q.6-9 0-16.5M0-4.5Q-2.8-5.4-4.6-8.4M0-4.5Q2.8-5.4 4.6-8.4M0-9.5Q-1.8-10.6-3-13M0-9.5Q1.8-10.6 3-13";

interface Leaf {
  x: number;
  y: number;
  angle: number;
  scale: number;
  fill: string;
  stemX: number;
  stemY: number;
}

interface Point {
  x: number;
  y: number;
}

/**
 * Ivy lying along an edge and falling over its end. The edge runs along the
 * x axis to the corner at the origin; the vine crosses the corner and hangs
 * down +y. `run` is how far it lies along the edge, `drop` how far it hangs.
 */
function growDrape(run: number, drop: number, seed: number, leafScale: number) {
  const rand = random(seed);
  const phase = rand() * Math.PI * 2;
  const amp = Math.min(6, drop / 14) * (0.7 + rand() * 0.5);
  const wave = 24 + rand() * 10;

  const runner: Point[] = [];
  for (let x = -run; x < 0; x += 4) runner.push({ x, y: 1.1 * Math.sin(x / 19 + phase) });
  // Over the edge: a bend round the corner, then hanging.
  const hanging: Point[] = [
    { x: 0, y: 0.4 },
    { x: 2.4, y: 1.4 },
    { x: 4, y: 3.4 },
    { x: 4.8, y: 6 },
  ];
  for (let y = 10; y <= drop; y += 4) {
    hanging.push({ x: 4.8 + amp * Math.sin((y - 6) / wave + phase) * Math.min(1, (y - 6) / 30), y });
  }

  const line = (pts: Point[]) => pts.map((p, i) => `${i ? "L" : "M"}${r(p.x)} ${r(p.y)}`).join("");
  const leaf = (at: Point, angle: number, scale: number): Leaf => {
    const reach = 3 + rand() * 2.5;
    const rad = ((angle - 90) * Math.PI) / 180;
    return {
      stemX: r(at.x),
      stemY: r(at.y),
      x: r(at.x + Math.cos(rad) * reach),
      y: r(at.y + Math.sin(rad) * reach),
      angle: r(angle),
      scale: r(scale),
      fill: LEAF_FILLS[Math.floor(rand() * LEAF_FILLS.length)],
    };
  };

  // Along the edge most leaves fall over its front; a few lie on top. They
  // are young and small at the far end, full grown at the corner.
  const onEdge: Leaf[] = [];
  for (let x = -run + 6 + rand() * 4; x < -4; x += (11 + rand() * 7) * leafScale) {
    const t = (x + run) / run;
    const size = leafScale * (0.55 + 0.5 * t) * (0.85 + rand() * 0.3);
    const at = { x, y: 1.1 * Math.sin(x / 19 + phase) };
    onEdge.push(
      rand() < 0.72
        ? leaf(at, 180 + (rand() - 0.5) * 80, size)
        : leaf(at, (rand() - 0.5) * 90, Math.min(size, leafScale * 0.8)),
    );
  }

  // Hanging, the tips point down and out, alternating sides, smaller toward
  // the end, which finishes in a pair of new leaves.
  const below: Leaf[] = [];
  let side = rand() < 0.5 ? -1 : 1;
  for (let y = 8; y < drop - 4; y += (12 + rand() * 7) * leafScale) {
    const u = y / drop;
    const x = 4.8 + amp * Math.sin((y - 6) / wave + phase) * Math.min(1, (y - 6) / 30);
    below.push(leaf({ x, y }, 180 - side * (18 + rand() * 30), leafScale * (1.15 - 0.55 * u) * (0.85 + rand() * 0.3)));
    side = -side;
  }
  const tip = hanging[hanging.length - 1];
  below.push(leaf(tip, 200, leafScale * 0.5), leaf(tip, 160, leafScale * 0.42));

  return {
    runner: line([...runner, { x: 0, y: 0.4 }]),
    hanging: line(hanging),
    onEdge,
    below,
    box: { minX: -run - 18, maxX: 4.8 + amp + 22, minY: -22, maxY: drop + 26 },
  };
}

const drapes = new Map<string, ReturnType<typeof growDrape>>();

function Leaves({ leaves }: { leaves: Leaf[] }) {
  return leaves.map((leaf, i) => (
    <g key={i}>
      <line
        x1={leaf.stemX}
        y1={leaf.stemY}
        x2={leaf.x}
        y2={leaf.y}
        style={{ stroke: "var(--color-ivy-deep)" }}
        strokeWidth="0.9"
      />
      <g transform={`translate(${leaf.x} ${leaf.y}) rotate(${leaf.angle}) scale(${leaf.scale})`}>
        <path d={HEART} style={{ fill: leaf.fill }} />
        <path d={HEART_SHADE} fill="#000" opacity="0.18" />
        <path d={HEART_VEINS} fill="none" style={{ stroke: "var(--color-ivy-pale)" }} strokeWidth="0.45" opacity="0.55" />
      </g>
    </g>
  ));
}

/**
 * Ivy draped over the end of an edge: a rule, a shelf, the desk's border.
 * Place it at the corner it falls over (a zero-size anchor: `absolute
 * right-0 bottom-0` on a rule's right end, say); `side` is which end that is.
 * The hanging part sways from the corner; the part on the edge stays put.
 */
export function Drape({
  run,
  drop,
  side = "right",
  seed = 1,
  leafScale = 1,
  sway = true,
  className = "",
}: {
  run: number;
  drop: number;
  side?: "left" | "right";
  seed?: number;
  leafScale?: number;
  sway?: boolean;
  className?: string;
}) {
  const key = `${run}:${drop}:${seed}:${leafScale}`;
  if (!drapes.has(key)) drapes.set(key, growDrape(run, drop, seed, leafScale));
  const { runner, hanging, onEdge, below, box } = drapes.get(key)!;
  // A left-hand drape is the right-hand one mirrored, so x runs the other way.
  const minX = side === "right" ? box.minX : -box.maxX;
  const width = box.maxX - box.minX;
  const height = box.maxY - box.minY;
  const stem = { stroke: "var(--color-ivy-deep)" } as const;
  return (
    <div className={`pointer-events-none absolute h-0 w-0 ${className}`} aria-hidden="true">
      <svg
        viewBox={`${r(minX)} ${box.minY} ${r(width)} ${height}`}
        width={r(width)}
        height={height}
        className="absolute overflow-visible"
        style={{ left: r(minX), top: box.minY }}
      >
        <g transform={side === "left" ? "scale(-1 1)" : undefined}>
          <path d={runner} fill="none" style={stem} strokeWidth="1.3" strokeLinecap="round" />
          <Leaves leaves={onEdge} />
          <g
            className={sway ? "sway-hang" : undefined}
            style={{ transformBox: "view-box", transformOrigin: "0 0" }}
          >
            <path d={hanging} fill="none" style={stem} strokeWidth="1.3" strokeLinecap="round" />
            <Leaves leaves={below} />
          </g>
        </g>
      </svg>
    </div>
  );
}

/* ── Fern ────────────────────────────────────────────────────────────────── */

/** One pinna: a lanceolate leaflet with scalloped edges, along +x, `len` long. */
function pinnaPath(len: number, width: number): string {
  const lobes = Math.max(3, Math.round(len / 4.5));
  const half = (s: number) => width * Math.pow(Math.sin(Math.PI * Math.min(1, s * 1.08)), 0.7) * (1 - 0.35 * s);
  let top = "M0 0";
  let bottom = "";
  for (let i = 1; i <= lobes; i++) {
    const s0 = (i - 1) / lobes;
    const s1 = i / lobes;
    const mid = (s0 + s1) / 2 + 0.04;
    // Each lobe bulges out between two notches that sit nearer the midrib.
    top += `Q${r(mid * len)} ${r(-half(mid) * 1.25)} ${r(s1 * len)} ${r(-half(s1) * 0.55)}`;
    bottom = `Q${r(mid * len)} ${r(half(mid) * 1.25)} ${r(s0 * len)} ${r(s0 === 0 ? 0 : half(s0) * 0.55)}` + bottom;
  }
  return `${top}L${r(len)} 0L${r(len)} ${r(half(1) * 0.55)}${bottom}Z`;
}

function growFern(length: number, lean: number, seed: number) {
  const rand = random(seed);
  // The rachis: a quadratic curve from the base (0,0) up to the tip, leaning.
  const p1 = { x: lean * length * 0.15, y: -length * 0.55 };
  const p2 = { x: lean * length, y: -length };
  const at = (t: number) => ({
    x: 2 * (1 - t) * t * p1.x + t * t * p2.x,
    y: 2 * (1 - t) * t * p1.y + t * t * p2.y,
  });
  const tangent = (t: number) => {
    const dx = 2 * (1 - t) * p1.x + 2 * t * (p2.x - p1.x);
    const dy = 2 * (1 - t) * p1.y + 2 * t * (p2.y - p1.y);
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  };

  const count = Math.round(length / 11);
  const pinnae: { x: number; y: number; angle: number; d: string; fill: string }[] = [];
  for (let i = 0; i < count; i++) {
    const t = 0.1 + (i / count) * 0.88;
    const len = length * 0.3 * Math.pow(1 - t, 0.75) * Math.min(1, (t - 0.04) * 5);
    if (len < 2.5) continue;
    const { x, y } = at(t);
    const along = tangent(t);
    const spread = 62 - t * 22;
    for (const side of [-1, 1]) {
      pinnae.push({
        x: r(x),
        y: r(y),
        angle: r(along + side * spread + (rand() - 0.5) * 6),
        d: pinnaPath(len * (0.92 + rand() * 0.16), Math.max(1.6, len * 0.17)),
        fill: LEAF_FILLS[(i + (side > 0 ? 1 : 0)) % 2],
      });
    }
  }
  const tip = at(1);
  const rachis = `M0 0Q${r(p1.x)} ${r(p1.y)} ${r(tip.x)} ${r(tip.y)}`;
  return { rachis, pinnae, tip };
}

const ferns = new Map<string, ReturnType<typeof growFern>>();

function frond(length: number, lean: number, seed: number) {
  const key = `${length}:${lean}:${seed}`;
  if (!ferns.has(key)) ferns.set(key, growFern(length, lean, seed));
  return ferns.get(key)!;
}

/** One frond's shapes, its base at the origin, for drawing inside an SVG. */
function Frond({
  length,
  lean,
  seed,
  pressed = false,
}: {
  length: number;
  lean: number;
  seed: number;
  pressed?: boolean;
}) {
  const { rachis, pinnae } = frond(length, lean, seed);
  return (
    <>
      <path
        d={rachis}
        fill="none"
        style={{ stroke: pressed ? "var(--color-herb)" : "var(--color-ivy-deep)" }}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {pinnae.map((p, i) => (
        <path
          key={i}
          d={p.d}
          transform={`translate(${p.x} ${p.y}) rotate(${p.angle})`}
          style={{ fill: pressed ? "var(--color-herb)" : p.fill }}
        />
      ))}
    </>
  );
}

/** A fern frond, its base at the bottom of the box. */
function Fern({
  length,
  lean,
  seed,
  pressed = false,
  className = "",
}: {
  length: number;
  /** How far the tip leans sideways, as a share of the length; negative leans left. */
  lean: number;
  seed: number;
  /** Dried between pages: one faded colour, for parchment. */
  pressed?: boolean;
  className?: string;
}) {
  const reach = length * 0.32;
  const minX = Math.min(0, lean * length) - reach;
  const maxX = Math.max(0, lean * length) + reach;
  return (
    <svg
      viewBox={`${r(minX)} ${r(-length - 6)} ${r(maxX - minX)} ${r(length + 8)}`}
      className={`pointer-events-none overflow-visible ${className}`}
      aria-hidden="true"
    >
      <Frond length={length} lean={lean} seed={seed} pressed={pressed} />
    </svg>
  );
}

/** The fronds of a potted fern: length, lean, seed, and the angle each leaves the pot at. */
const POT_FRONDS: [number, number, number, number][] = [
  [100, -0.95, 31, -62],
  [94, 1, 37, 64],
  [110, -0.7, 41, -30],
  [106, 0.75, 35, 32],
  [100, -0.1, 33, -4],
  [92, 0.18, 39, 6],
];

/**
 * A fern in a brass pot, standing on whatever line it is placed on: its box's
 * bottom edge is the pot's foot. The fronds sway from the rim.
 */
export function PottedFern({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="-120 -112 240 144" className={`pointer-events-none overflow-visible ${className}`} aria-hidden="true">
      {POT_FRONDS.map(([length, lean, seed, angle], i) => (
        <g
          key={seed}
          className="sway-root"
          style={{
            transformBox: "view-box",
            transformOrigin: "0 0",
            ["--sway" as string]: `${9 + i * 1.7}s`,
            ["--sway-delay" as string]: `${-i * 2.3}s`,
          }}
        >
          <g transform={`rotate(${angle})`}>
            <Frond length={length} lean={lean} seed={seed} />
          </g>
        </g>
      ))}
      {/* The pot: a rolled rim, a tapering body with a band, a foot. */}
      <path d="M-15 3 -12 27Q-11.6 29.5-9 29.5H9Q11.6 29.5 12 27L15 3Z" style={{ fill: "var(--color-frame)" }} />
      <path d="M2 3H15L12 27Q11.6 29.5 9 29.5H2Z" fill="#000" opacity="0.22" />
      <path d="M-14.2 9.5H14.2" strokeWidth="0.8" style={{ stroke: "var(--color-brass)" }} opacity="0.7" />
      <rect x="-17.5" y="-1" width="35" height="5" rx="1.6" style={{ fill: "var(--color-brass)" }} />
      <rect x="-17.5" y="2.4" width="35" height="1.6" fill="#000" opacity="0.2" />
      <path d="M-8 29.5-9 32H9L8 29.5Z" style={{ fill: "var(--color-brass-deep)" }} />
    </svg>
  );
}

/** A fern dried flat on the page, held by a strip of tape across its stem. */
export function PressedFern({ className = "" }: { className?: string }) {
  return (
    <div className={`pointer-events-none ${className}`} aria-hidden="true">
      <Fern length={170} lean={-0.18} seed={11} pressed className="h-full w-full opacity-40" />
      <span className="absolute bottom-[16%] left-[58%] h-[9%] w-[34%] -translate-x-1/2 rotate-[-28deg] bg-parchment-bright/70 shadow-[0_1px_2px_rgba(42,31,23,0.15)]" />
    </div>
  );
}

/* ── Laurel ──────────────────────────────────────────────────────────────── */

/** A lanceolate laurel leaf, base at the origin, tip along -y, 13 units long. */
const LAUREL_LEAF = "M0 0C-2.6-3-2.7-9 0-13 2.7-9 2.6-3 0 0Z";

/** A laurel sprig growing rightwards from the origin, 46 units long. */
function LaurelSprig() {
  const pairs = [6, 15, 24, 33];
  return (
    <g>
      <path d="M0 0Q23 -2.5 46 -1" fill="none" style={{ stroke: "var(--color-ivy-deep)" }} strokeWidth="1" />
      {pairs.map((x, i) => {
        const s = 1 - i * 0.12;
        const y = -x * 0.05;
        return (
          <g key={x}>
            <path d={LAUREL_LEAF} style={{ fill: "var(--color-ivy)" }} transform={`translate(${x} ${r(y)}) rotate(58) scale(${r(s)})`} />
            <path d={LAUREL_LEAF} style={{ fill: "var(--color-ivy-lit)" }} transform={`translate(${x + 2} ${r(y)}) rotate(118) scale(${r(s)})`} />
          </g>
        );
      })}
      <path d={LAUREL_LEAF} style={{ fill: "var(--color-ivy-lit)" }} transform="translate(44 -1.2) rotate(84) scale(0.62)" />
      <circle cx="10" cy="3.4" r="1.3" style={{ fill: "var(--color-brass)" }} />
      <circle cx="28" cy="-4.6" r="1.1" style={{ fill: "var(--color-brass)" }} />
    </g>
  );
}

/** Two sprigs back to back: the fleuron at the centre of a rule. */
export function Laurel({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="-50 -12 100 24" className={`overflow-visible ${className}`} aria-hidden="true">
      <g transform="translate(3 0)">
        <LaurelSprig />
      </g>
      <g transform="translate(-3 0) scale(-1 1)">
        <LaurelSprig />
      </g>
      <circle r="1.6" style={{ fill: "var(--color-gold)" }} />
    </svg>
  );
}

/** A rule between sections, with laurel at its centre. */
export function LaurelRule({
  className = "",
  tone = "dark",
}: {
  className?: string;
  /** `paper` on parchment, where the line is the paper's rule colour. */
  tone?: "dark" | "paper";
}) {
  const line = tone === "paper" ? "bg-line-paper" : "bg-line";
  return (
    <div className={`flex items-center gap-4 ${className}`} aria-hidden="true">
      <span className={`h-px flex-1 ${line}`} />
      <Laurel className="h-5 w-20 shrink-0" />
      <span className={`h-px flex-1 ${line}`} />
    </div>
  );
}
