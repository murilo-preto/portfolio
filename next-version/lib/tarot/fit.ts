// Sizing cards to a box: the study game keeps a question and its answer on
// one screen, so its cards take whatever room the text leaves them, rather
// than a width fixed in advance. Pure, so it can be tested without a DOM.

/** A deck's CSS aspect ratio ("19 / 32") as width over height. */
export function aspectValue(aspect: string): number {
  const [w, h] = aspect.split("/").map((n) => Number(n.trim()));
  return w > 0 && h > 0 ? w / h : 19 / 32;
}

export interface FitOptions {
  /** How many cards to place. */
  count: number;
  /** Width over height. */
  aspect: number;
  /** Space between cards, both ways. */
  gap: number;
  /** Height under each card that is not card: a name, a key. */
  below?: number;
  /** The widest a card may grow. */
  maxWidth?: number;
}

export interface Fit {
  cols: number;
  /** Card width in px, whole; 0 when nothing fits. */
  width: number;
}

/**
 * The column count and card width that give the largest cards in a box of
 * `boxWidth` × `boxHeight`. Rows are as many as the count needs; a count of
 * four is tried as one row and as two by two.
 */
export function fitCards(boxWidth: number, boxHeight: number, options: FitOptions): Fit {
  const { count, aspect, gap, below = 0, maxWidth = Infinity } = options;
  const layouts = count === 4 ? [4, 2] : [count];
  let best: Fit = { cols: layouts[0], width: 0 };
  for (const cols of layouts) {
    const rows = Math.ceil(count / cols);
    const byWidth = (boxWidth - gap * (cols - 1)) / cols;
    const byHeight = ((boxHeight - gap * (rows - 1)) / rows - below) * aspect;
    const width = Math.floor(Math.max(0, Math.min(byWidth, byHeight, maxWidth)));
    if (width > best.width) best = { cols, width };
  }
  return best;
}
