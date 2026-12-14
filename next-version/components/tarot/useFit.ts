"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { fitCards, type Fit, type FitOptions } from "@/lib/tarot/fit";

/**
 * Measures a box and sizes cards to fill it (`fitCards`), again whenever the
 * box changes size: the window turns, or an answer's note takes room below.
 * `inset` is kept free on every side, for what stands out past a card: its
 * ring and its mark once answered.
 */
export function useFit<T extends HTMLElement>({
  count,
  aspect,
  gap,
  below,
  maxWidth,
  inset = 0,
}: FitOptions & { inset?: number }) {
  const ref = useRef<T>(null);
  // `glide` turns on once the cards have a size: the first fit is where they
  // start, and only changes after it should be seen to happen.
  const [fit, setFit] = useState<Fit & { glide: boolean }>({ cols: count, width: 0, glide: false });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const next = fitCards(el.clientWidth - 2 * inset, el.clientHeight - 2 * inset, {
        count,
        aspect,
        gap,
        below,
        maxWidth,
      });
      setFit((prev) =>
        prev.cols === next.cols && prev.width === next.width ? prev : { ...next, glide: prev.width > 0 },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [count, aspect, gap, below, maxWidth, inset]);

  return [ref, fit] as const;
}
