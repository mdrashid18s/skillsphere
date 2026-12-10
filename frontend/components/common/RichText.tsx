"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X, ZoomIn } from "lucide-react";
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

/**
 * Full-screen view of an image (click anywhere or press Esc to close). Rendered into <body> so a
 * moving parent (the test screen animates questions) can't shift it, and its clicks never reach
 * the option tile underneath (so closing it doesn't pick an answer).
 */
export function ImageZoom({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const close = (e: React.MouseEvent) => {
    e.stopPropagation();
    onClose();
  };
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={alt} onClick={close} className="fixed inset-0 z-[200] grid cursor-zoom-out place-items-center bg-navy-950/80 p-4 backdrop-blur-sm">
      {/* eslint-disable-next-line @next/next/no-img-element -- served by the API, size unknown */}
      {/* Small pictures are drawn bigger too (at least about 60% of the screen's height). */}
      <img src={src} alt={alt} className="h-auto min-h-[min(60vh,32rem)] w-auto max-h-[88vh] max-w-[95vw] rounded-xl bg-white object-contain p-2 shadow-2xl" />
      <p className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-navy-700 shadow">Click anywhere to close</p>
      <button type="button" onClick={close} className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/90 text-navy-900 shadow" aria-label="Close">
        <X className="h-5 w-5" />
      </button>
    </div>,
    document.body,
  );
}

/**
 * Student screens: the picture in one small size; a click opens it big in a popup that stays until the
 * next click (never picks the answer it sits in).
 */
function CompactImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [big, setBig] = useState(false);
  const open = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setBig(true);
  };
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- served by the API, size unknown */}
      <img
        src={src}
        alt={alt}
        loading="lazy"
        role="button"
        tabIndex={0}
        title="Click to see it bigger"
        onClick={open}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && open(e)}
        className={cn("q-compact-img rounded-xl border border-navy-100 bg-white", className)}
      />
      {big && <ImageZoom src={src} alt={alt} onClose={() => setBig(false)} />}
    </>
  );
}

/** A question's diagram / photo. Scales to fit any screen; click it to see it full size. `compact`: see CompactImage. */
export function QuestionImage({ src, className, compact = false }: { src?: string | null; className?: string; compact?: boolean }) {
  const [zoom, setZoom] = useState(false);
  if (!src) return null;
  if (compact) return <CompactImage src={src} alt="Diagram for this question" className={cn("mt-3", className)} />;
  return (
    <>
      <button type="button" onClick={() => setZoom(true)} className={cn("group relative mt-3 block max-w-full cursor-zoom-in rounded-xl focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200", className)} aria-label="Open the diagram full size">
        {/* eslint-disable-next-line @next/next/no-img-element -- served by the API, size unknown */}
        <img src={src} alt="Diagram for this question" loading="lazy" className="max-h-72 max-w-full rounded-xl border border-navy-100 bg-white object-contain sm:max-h-80" />
        <span className="absolute bottom-2 right-2 grid h-8 w-8 place-items-center rounded-lg bg-white/90 text-navy-700 opacity-80 shadow-sm transition group-hover:opacity-100" aria-hidden>
          <ZoomIn className="h-4 w-4" />
        </span>
      </button>
      {zoom && <ImageZoom src={src} alt="Diagram for this question" onClose={() => setZoom(false)} />}
    </>
  );
}

/**
 * An answer option's image, inside the option tile. A small magnifier opens it full size without
 * choosing the option (the tile itself stays the click target for answering).
 */
export function OptionImage({ src, label, className, compact = false }: { src?: string | null; label: string; className?: string; compact?: boolean }) {
  const [zoom, setZoom] = useState(false);
  if (!src) return null;
  if (compact) return <CompactImage src={src} alt={`Option ${label}`} className={cn("mt-2", className)} />;
  return (
    <span className={cn("relative mt-2 block w-full", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- served by the API, size unknown */}
      <img src={src} alt={`Option ${label}`} loading="lazy" className="h-32 w-full rounded-lg border border-navy-100 bg-white object-contain sm:h-36" />
      <span
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          setZoom(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            setZoom(true);
          }
        }}
        className="absolute bottom-1.5 right-1.5 grid h-7 w-7 cursor-zoom-in place-items-center rounded-md bg-white/95 text-navy-700 shadow-sm ring-1 ring-navy-100 hover:text-navy-950"
        aria-label={`Open option ${label} full size`}
      >
        <ZoomIn className="h-3.5 w-3.5" />
      </span>
      {zoom && <ImageZoom src={src} alt={`Option ${label}`} onClose={() => setZoom(false)} />}
    </span>
  );
}
