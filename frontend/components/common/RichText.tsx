"use client";

import { Fragment, useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { cn } from "@/utils/cn";

type Part = { kind: "text"; value: string } | { kind: "math"; value: string; display: boolean };

/** Splits "Find $x$ if $$x^2=4$$" into text and math parts. "\$" is a literal dollar sign. */
function split(input: string): Part[] {
  const parts: Part[] = [];
  const re = /\$\$([\s\S]+?)\$\$|(?<!\\)\$((?:\\\$|[^$\n])+?)(?<!\\)\$/g;
  let last = 0;
  for (const m of input.matchAll(re)) {
    if (m.index > last) parts.push({ kind: "text", value: input.slice(last, m.index) });
    parts.push(m[1] !== undefined ? { kind: "math", value: m[1], display: true } : { kind: "math", value: m[2], display: false });
    last = m.index + m[0].length;
  }
  if (last < input.length) parts.push({ kind: "text", value: input.slice(last) });
  return parts.map((p) => (p.kind === "text" ? { ...p, value: p.value.replace(/\\\$/g, "$") } : p));
}

function renderMath(tex: string, display: boolean): string | null {
  try {
    // trust: false and the default strict mode: no \href, \url or raw HTML from question text.
    return katex.renderToString(tex, { displayMode: display, throwOnError: true, output: "html", trust: false });
  } catch {
    return null;
  }
}

/**
 * Question / option / explanation text with maths: write formulas between $…$ (inline)
 * or $$…$$ (on their own line), e.g. "Find $\frac{dy}{dx}$ for $y = x^2$". Line breaks are kept.
 */
export function RichText({ text, className, as: Tag = "span" }: { text: string | null | undefined; className?: string; as?: "span" | "div" | "p" }) {
  const parts = useMemo(() => (text && text.includes("$") ? split(text) : null), [text]);
  if (!text) return null;
  if (!parts)
    return (
      <Tag translate="no" className={cn("whitespace-pre-line", className)}>
        {text}
      </Tag>
    );

  return (
    <Tag translate="no" className={cn("whitespace-pre-line", className)}>
      {parts.map((p, i) => {
        if (p.kind === "text") return <Fragment key={i}>{p.value}</Fragment>;
        const html = renderMath(p.value, p.display);
        if (html === null) return <Fragment key={i}>{p.display ? `$$${p.value}$$` : `$${p.value}$`}</Fragment>;
        return <span key={i} className={p.display ? "my-2 block overflow-x-auto" : "inline-block max-w-full overflow-x-auto align-middle"} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </Tag>
  );
}

/** A question's diagram / photo. */
export function QuestionImage({ src, className }: { src?: string | null; className?: string }) {
  if (!src) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- served by the API, size unknown
    <img src={src} alt="Diagram for this question" loading="lazy" className={cn("mt-3 max-h-80 max-w-full rounded-xl border border-navy-100 bg-white object-contain", className)} />
  );
}
