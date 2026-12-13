import type { ReactNode } from "react";
import type { Element } from "@/lib/tarot/types";

// The typographic deck's engravings: one emblem per Major, a mark per court
// rank and the alchemical sign of each element. Line art in the manner of
// SuitIcon, so every card is told apart by its drawing, not only its name.
// The Majors draw on a 60-unit grid, the marks on SuitIcon's 24. Each Major
// takes the one or two objects tradition gives the card: the Priestess's
// pillars, the Hermit's lantern, the Hanged Man's tree.

const f = (n: number) => Math.round(n * 100) / 100;

/** A star polygon: `points` tips between radius `outer` and `inner`. */
function star(cx: number, cy: number, points: number, outer: number, inner: number, turn = -90) {
  const d: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = ((turn + (i * 180) / points) * Math.PI) / 180;
    d.push(`${i === 0 ? "M" : "L"}${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`);
  }
  return `${d.join("")}Z`;
}

/** A pentagram drawn in one stroke, as the suit of Ouros draws it. */
function pentagram(cx: number, cy: number, r: number, turn = -90) {
  const pts = [0, 2, 4, 1, 3].map((k) => {
    const a = ((turn + k * 72) * Math.PI) / 180;
    return `${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`;
  });
  return `M${pts.join("L")}Z`;
}

/** `n` straight rays between radii `r1` and `r2`. */
function rays(cx: number, cy: number, n: number, r1: number, r2: number, offset = 0) {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a = ((offset + (i * 360) / n) * Math.PI) / 180;
    d += `M${f(cx + r1 * Math.cos(a))} ${f(cy + r1 * Math.sin(a))}L${f(cx + r2 * Math.cos(a))} ${f(cy + r2 * Math.sin(a))}`;
  }
  return d;
}

/** Dots along an arc, angles in degrees. */
function dotArc(cx: number, cy: number, r: number, from: number, to: number, n: number, size = 0.9) {
  return Array.from({ length: n }, (_, i) => {
    const a = ((from + ((to - from) * i) / (n - 1)) * Math.PI) / 180;
    return <circle key={i} cx={f(cx + r * Math.cos(a))} cy={f(cy + r * Math.sin(a))} r={size} className="fill-current" stroke="none" />;
  });
}

const lemniscate = (cx: number, cy: number, w: number) => {
  const h = w / 2;
  const v = w * 0.28;
  return `M${cx} ${cy}C${cx - h * 0.4} ${cy - v} ${cx - h} ${cy - v} ${cx - h} ${cy}S${cx - h * 0.4} ${cy + v} ${cx} ${cy}S${cx + h} ${cy - v} ${cx + h} ${cy}S${cx + h * 0.4} ${cy + v} ${cx} ${cy}Z`;
};

/** A wreath of leaves round an ellipse: the World's mandorla. */
function wreath(cx: number, cy: number, rx: number, ry: number, n: number) {
  let d = "";
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const x = cx + rx * Math.cos(t);
    const y = cy + ry * Math.sin(t);
    // Tangent, then a leaf leaning along it and outward.
    const tx = -rx * Math.sin(t);
    const ty = ry * Math.cos(t);
    const len = Math.hypot(tx, ty);
    const ux = tx / len;
    const uy = ty / len;
    const nx = Math.cos(t);
    const ny = Math.sin(t);
    const lx = x + 3 * (ux * 0.8 + nx * 0.6);
    const ly = y + 3 * (uy * 0.8 + ny * 0.6);
    d += `M${f(x)} ${f(y)}Q${f(x + 2 * nx + 1.2 * ux)} ${f(y + 2 * ny + 1.2 * uy)} ${f(lx)} ${f(ly)}Q${f(x + 0.4 * nx + 2.4 * ux)} ${f(y + 0.4 * ny + 2.4 * uy)} ${f(x)} ${f(y)}`;
  }
  return d;
}

const Fill = ({ d }: { d: string }) => <path d={d} className="fill-current" stroke="none" />;

const MAJORS: Record<number, ReactNode> = {
  // 0 · O Louco: the bundle on his staff, the cliff's edge, the sun behind.
  0: (
    <>
      <circle cx="48" cy="9" r="4" />
      <path d={rays(48, 9, 12, 5.8, 8.2)} />
      <path d="M5 47H33L35.5 51L33.5 56" />
      <path d="M13 45L33 25" />
      <path d="M32.2 25.8C29.5 20.5 35.5 16.5 39 19.8C42 22.8 38.2 27.8 32.2 25.8Z" />
      <circle cx="13" cy="29" r="2.4" />
      <path d={rays(13, 29, 5, 2.4, 4.4, -90)} />
    </>
  ),
  // I · O Mago: the lemniscate over the raised wand, the table below.
  1: (
    <>
      <path d={lemniscate(30, 10, 16)} />
      <path d="M30 19V45" />
      <circle cx="30" cy="18.5" r="1.4" className="fill-current" stroke="none" />
      <circle cx="30" cy="45.5" r="1.4" className="fill-current" stroke="none" />
      <path d="M8 50H52M12 50V56M48 50V56" />
      <path d={rays(30, 18.5, 6, 3.5, 6.5, -90)} opacity="0.7" />
    </>
  ),
  // II · A Sacerdotisa: Boaz dark, Jachin light, the moon at her feet.
  2: (
    <>
      <path d="M12 52V14H19V52M10.5 14H20.5M10.5 52H20.5M11.5 11H19.5" />
      <Fill d="M13 15.5H18V50.5H13Z" />
      <path d="M41 52V14H48V52M39.5 14H49.5M39.5 52H49.5M40.5 11H48.5" />
      <path d="M30 18V32M23 25H37" />
      <path d="M24.5 44A6.5 6.5 0 0 0 35.5 44A8 8 0 0 1 24.5 44Z" />
      {dotArc(30, 25, 10, 200, 340, 5, 0.8)}
    </>
  ),
  // III · A Imperatriz: Venus, crowned with twelve stars.
  3: (
    <>
      <circle cx="30" cy="27" r="9" />
      <path d="M30 36V54M23.5 46H36.5" />
      {dotArc(30, 27, 15, 195, 345, 12, 0.85)}
    </>
  ),
  // IV · O Imperador: the ram's horns over the stone throne.
  4: (
    <>
      <path d="M30 34V19C30 11 25.5 7.5 20.5 8.5C15.5 9.5 14.5 15.5 18.5 17.5" />
      <path d="M30 19C30 11 34.5 7.5 39.5 8.5C44.5 9.5 45.5 15.5 41.5 17.5" />
      <path d="M17 36H43V54H17Z" />
      <path d="M21 40H39V54" opacity="0.7" />
      <path d="M14 36H46" />
    </>
  ),
  // V · O Hierofante: the triple cross over the crossed keys.
  5: (
    <>
      <path d="M30 6V40M26 12H34M24 17H36M22 22H38" />
      <path d="M20.5 49.5L40 30M39.5 49.5L20 30" />
      <circle cx="18.5" cy="51.5" r="2.8" />
      <circle cx="41.5" cy="51.5" r="2.8" />
      <path d="M37.5 32.5L40 35M39.5 30.5L42 33M22.5 32.5L20 35M20.5 30.5L18 33" />
    </>
  ),
  // VI · Os Enamorados: two rings linked beneath the sun.
  6: (
    <>
      <circle cx="30" cy="11" r="4" />
      <path d={rays(30, 11, 10, 5.5, 8)} />
      <circle cx="23.5" cy="37" r="10" />
      <circle cx="36.5" cy="37" r="10" />
    </>
  ),
  // VII · O Carro: the starred canopy, the winged disc, two wheels.
  7: (
    <>
      <path d="M11 12Q30 5 49 12" />
      <path d="M15 11V27M45 11V27" />
      <path d={star(23, 14.5, 4, 2, 0.6)} />
      <path d={star(30, 13.5, 4, 2, 0.6)} />
      <path d={star(37, 14.5, 4, 2, 0.6)} />
      <path d="M13 27H47V40H13Z" />
      <circle cx="30" cy="33.5" r="2.4" />
      <path d="M21 33.5Q24.5 30 27.6 33.5M39 33.5Q35.5 30 32.4 33.5" />
      <circle cx="20" cy="47" r="6.5" />
      <circle cx="40" cy="47" r="6.5" />
      <path d={rays(20, 47, 4, 0, 6.5, 45)} opacity="0.7" />
      <path d={rays(40, 47, 4, 0, 6.5, 45)} opacity="0.7" />
    </>
  ),
  // VIII · A Força: the lion's sign, the lemniscate above it.
  8: (
    <>
      <path d={lemniscate(30, 9, 12)} />
      <circle cx="21" cy="39" r="5.2" />
      <path d="M26 37.5C23 23 40.5 18 42 29C43 37 35 41 38.5 48.5C40.5 52.5 46 52.5 47.5 48" />
    </>
  ),
  // IX · O Eremita: the lantern with its six-pointed star, the staff.
  9: (
    <>
      <path d="M15 5V56" />
      <circle cx="15" cy="5" r="1.4" className="fill-current" stroke="none" />
      <circle cx="35" cy="8" r="2" />
      <path d="M28 16L31 10.5H39L42 16Z" />
      <path d="M28 16V36H42V16" />
      <path d="M29.5 36L32 40.5H38L40.5 36" />
      <path d={star(35, 26, 6, 5.5, 3.2)} />
      <path d={rays(35, 26, 6, 7, 9, 0)} opacity="0.45" />
    </>
  ),
  // X · A Roda da Fortuna: the wheel of eight spokes.
  10: (
    <>
      <circle cx="30" cy="30" r="22" />
      <circle cx="30" cy="30" r="18.5" />
      <circle cx="30" cy="30" r="5.5" />
      <path d={rays(30, 30, 8, 5.5, 18.5, 22.5)} />
      {dotArc(30, 30, 20.25, 0, 270, 4, 1)}
    </>
  ),
  // XI · A Justiça: the scales.
  11: (
    <>
      <circle cx="30" cy="9.5" r="2" />
      <path d="M30 11.5V50M13 16H47M22 50H38M25 46.5H35" />
      <path d="M13 16L7.5 30M13 16L18.5 30M47 16L41.5 30M47 16L52.5 30" />
      <path d="M6.5 30Q13 37 19.5 30ZM40.5 30Q47 37 53.5 30Z" />
    </>
  ),
  // XII · O Enforcado: hung by one foot from the living tree, head haloed.
  12: (
    <>
      <path d="M12 55V11H48V55" />
      <path d="M17 11L16 7.5M24 11L25 7.5M36 11L35 7.5M43 11L44 7.5" />
      <path d="M30 11V19M30 19V35M30 23.5L36 27.5L30 30" />
      <path d="M30 35L25 39L30 41.5L35 39Z" />
      <circle cx="30" cy="45" r="3.5" />
      <circle cx="30" cy="45" r="7" strokeDasharray="1 1.8" />
    </>
  ),
  // XIII · A Morte: the scythe, the white rose.
  13: (
    <>
      <path d="M16 55C22 41 31 22 38 7" />
      <path d="M38 7C30 3.5 16 7 9 18C17 12 28 11 37 13" />
      <circle cx="42" cy="41" r="6.5" />
      <circle cx="42" cy="41" r="2.2" />
      <path d={rays(42, 41, 5, 2.2, 6.5, -90)} />
      <path d="M42 47.5V56M42 52C45 50 48 51 49 53" />
    </>
  ),
  // XIV · A Temperança: water poured cup to cup, one foot in the stream.
  14: (
    <>
      <path d="M11 11H22C22 17.5 19.5 21 16.5 21S11 17.5 11 11ZM16.5 21V25M13.5 25H19.5" />
      <path d="M38 32H49C49 38.5 46.5 42 43.5 42S38 38.5 38 32ZM43.5 42V46M40.5 46H46.5" />
      <path d="M21.5 12.5C31 14 35.5 21 38.5 31" strokeDasharray="2.2 1.6" />
      <path d="M20 15C28.5 17.5 33 23.5 37 32" strokeDasharray="1.2 2" opacity="0.7" />
      <path d="M6 54Q11 51 16 54T26 54T36 54T46 54T56 54" />
    </>
  ),
  // XV · O Diabo: the inverted star over the block, the chains.
  15: (
    <>
      <path d={pentagram(30, 17, 11, 90)} />
      <path d="M17 33H43V39H17Z" />
      <ellipse cx="22" cy="43" rx="1.5" ry="2.6" />
      <ellipse cx="22" cy="47.8" rx="2.4" ry="1.5" />
      <ellipse cx="22" cy="52.6" rx="1.5" ry="2.6" />
      <ellipse cx="38" cy="43" rx="1.5" ry="2.6" />
      <ellipse cx="38" cy="47.8" rx="2.4" ry="1.5" />
      <ellipse cx="38" cy="52.6" rx="1.5" ry="2.6" />
    </>
  ),
  // XVI · A Torre: struck by lightning, its crown thrown off.
  16: (
    <>
      <path d="M21 55L23.5 25H36.5L39 55" />
      <path d="M23.5 25V20.5H26.5V22.5H28.5V20.5H31.5V22.5H33.5V20.5H36.5V25" />
      <path d="M27.5 55V49.5A2.5 2.5 0 0 1 32.5 49.5V55M28.8 32H31.2V36H28.8Z" />
      <g transform="translate(14.5 13) rotate(-32)">
        <path d="M-5 2.5V-2.5L-2.5 0.5L0 -3.5L2.5 0.5L5 -2.5V2.5Z" />
      </g>
      <path d="M52 3L44 12.5L48 13.5L38.5 22.5" />
      <circle cx="12" cy="30" r="0.9" className="fill-current" stroke="none" />
      <circle cx="47" cy="31" r="0.9" className="fill-current" stroke="none" />
      <circle cx="15" cy="40" r="0.9" className="fill-current" stroke="none" />
      <circle cx="45" cy="42" r="0.9" className="fill-current" stroke="none" />
    </>
  ),
  // XVII · A Estrela: the great star, seven small ones, the water.
  17: (
    <>
      <path d={star(30, 24, 8, 14, 4.8)} />
      {[
        [9, 9],
        [51, 9],
        [6, 27],
        [54, 27],
        [12, 42],
        [48, 42],
        [30, 4.5],
      ].map(([x, y]) => (
        <path key={`${x}-${y}`} d={star(x, y, 4, 2.6, 0.8)} />
      ))}
      <path d="M6 53Q11.5 50 17 53T28 53T39 53T50 53T56 53" />
    </>
  ),
  // XVIII · A Lua: the moon in rays, dew falling, the two towers.
  18: (
    <>
      <circle cx="30" cy="19" r="10" />
      <path d="M33 10.5A9 9 0 1 0 33 27.5A7 7 0 1 1 33 10.5Z" />
      <path d={rays(30, 19, 16, 12, 14.5)} />
      <path d="M24 33.5Q25.8 36 24 37.5Q22.2 36 24 33.5ZM30 35.5Q31.8 38 30 39.5Q28.2 38 30 35.5ZM36 33.5Q37.8 36 36 37.5Q34.2 36 36 33.5Z" />
      <path d="M6 56V41L9.5 37L13 41V56M47 56V41L50.5 37L54 41V56" />
      <path d="M30 56C25 52.5 35 49.5 30 45" />
    </>
  ),
  // XIX · O Sol: straight and wavy rays, as the old decks draw it.
  19: (
    <>
      <circle cx="30" cy="30" r="9" />
      <circle cx="30" cy="30" r="6" strokeDasharray="1 1.8" />
      <path d={rays(30, 30, 8, 12, 24)} />
      {Array.from({ length: 8 }, (_, i) => {
        const a = ((22.5 + i * 45) * Math.PI) / 180;
        const ux = Math.cos(a);
        const uy = Math.sin(a);
        const px = -uy;
        const py = ux;
        const pt = (r: number, o: number) => `${f(30 + r * ux + o * px)} ${f(30 + r * uy + o * py)}`;
        return <path key={i} d={`M${pt(12, 0)}Q${pt(14.5, 2)} ${pt(16, 0)}T${pt(20, 0)}`} />;
      })}
    </>
  ),
  // XX · O Julgamento: the trumpet and its banner, the opened tomb.
  20: (
    <>
      <path d="M12 6L33.5 27.5M11 8L14 5" />
      <path d="M33.5 27.5Q36 32 36.5 37.5L43.5 30.5Q38 30 33.5 27.5Z" />
      <path d="M18 12V24L26 32V20" />
      <path d="M22 16V28M18 18L26 26" />
      <path d="M15 49H45V55H15Z" />
      <path d="M26 49L23 42M34 49L37 42M30 49V43" />
      <circle cx="30" cy="40.5" r="2.3" />
    </>
  ),
  // XXI · O Mundo: the wreath tied twice, the four corners of the world.
  21: (
    <>
      <ellipse cx="30" cy="30" rx="12.5" ry="20" />
      <path d={wreath(30, 30, 12.5, 20, 22)} />
      <path d="M26.5 7.5L33.5 12.5M33.5 7.5L26.5 12.5M26.5 47.5L33.5 52.5M33.5 47.5L26.5 52.5" />
      <path d={star(30, 30, 4, 4, 1.2)} />
      <circle cx="5" cy="5" r="2" />
      <circle cx="55" cy="5" r="2" />
      <circle cx="5" cy="55" r="2" />
      <circle cx="55" cy="55" r="2" />
    </>
  ),
};

/** The emblem of the Major numbered `number`, 0–21. */
export function MajorEmblem({ number, className }: { number: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 60 60"
      fill="none"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`overflow-visible ${className ?? ""}`}
      aria-hidden="true"
    >
      {MAJORS[number]}
    </svg>
  );
}

// Court ranks, 11–14, as the object each figure is known by: the page's
// plume, the knight's horseshoe, the queen's orbed coronet, the king's crown
// with its cross.
const RANKS: Record<number, ReactNode> = {
  11: (
    <>
      <path d="M6 21C7.5 13 12.5 6 19.5 3C19.5 10.5 15 17 6 21Z" />
      <path d="M6 21L15 10.5M11 15.5L8.5 13.5M13 13L11 10.5M10.5 17.5L13.5 18" />
    </>
  ),
  12: (
    <>
      <path d="M6 21V12A6 6 0 0 1 18 12V21M9.2 21V12A2.8 2.8 0 0 1 14.8 12V21" />
      <path d="M4.5 21H10.5M13.5 21H19.5" />
    </>
  ),
  13: (
    <>
      <path d="M4.5 19.5L5.5 10L9.5 14.5L12 8L14.5 14.5L18.5 10L19.5 19.5Z" />
      <path d="M5 17H19" />
      <circle cx="5.5" cy="8.6" r="1.2" />
      <circle cx="12" cy="6.4" r="1.2" />
      <circle cx="18.5" cy="8.6" r="1.2" />
    </>
  ),
  14: (
    <>
      <path d="M4.5 20H19.5M4.5 20L4 11L8.5 14.5L12 9.5L15.5 14.5L20 11L19.5 20M4.5 17H19.5" />
      <path d="M12 9.5V3M9.8 5.2H14.2" />
    </>
  ),
};

export function RankMark({ rank, className }: { rank: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {RANKS[rank]}
    </svg>
  );
}

// The alchemical triangles: fire and air point up, water and earth down; air
// and earth are crossed.
const ELEMENTS: Record<Element, string> = {
  fire: "M12 4.5L19.5 18.5H4.5Z",
  air: "M12 4.5L19.5 18.5H4.5ZM7.3 13.2H16.7",
  water: "M4.5 5.5H19.5L12 19.5Z",
  earth: "M4.5 5.5H19.5L12 19.5ZM7.3 10.8H16.7",
};

export function ElementGlyph({ element, className }: { element: Element; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d={ELEMENTS[element]} />
    </svg>
  );
}
