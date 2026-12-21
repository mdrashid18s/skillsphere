"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";

const useBeforePaint = typeof window !== "undefined" ? useLayoutEffect : useEffect;

// Where a description can be cut and still read as a phrase: before "and …", "who …", "in …", ", …", "· …", "— …", "(…".
const CUT = /\s*(?:[,;·—–(]|\s(?:and|&|with|for|from|by|or|to|who|that|which|in|on|of|at|across|per)\s)\s*/g;

/** The text, then shorter and shorter versions of it, each ending at a natural break (never mid-word). */
function versions(text: string, short?: string): string[] {
  const out = [text];
  if (short) out.push(short);
  const cuts = [...text.matchAll(CUT)].map((m) => m.index ?? 0).filter((i) => i >= 6).reverse();
  for (const i of cuts) out.push(text.slice(0, i).replace(/[\s,;:·—–-]+$/, ""));
  return out;
}

let canvas: HTMLCanvasElement | null = null;

/**
 * One line of text that never ends in "…" when it can help it: if the whole text does not fit, it
 * shows `short` or, failing that, the text up to its last natural break that fits ("Students' plans
 * and pending requests" → "Students' plans"). The full text is the tooltip.
 */
export function FitLine({ text, short, className }: { text: string; short?: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [shown, setShown] = useState(text);

  useBeforePaint(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const width = el.clientWidth;
      if (!width) return;
      canvas ??= document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const cs = getComputedStyle(el);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const all = versions(text, short);
      setShown(all.find((v) => ctx.measureText(v).width <= width) ?? all[all.length - 1]);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    // Web fonts can arrive after the first measure; measure again once they have.
    void document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [text, short]);

  return (
    <p ref={ref} className={cn("truncate", className)} title={shown !== text ? text : undefined}>
      {shown}
    </p>
  );
}
