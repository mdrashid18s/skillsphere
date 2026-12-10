"use client";

import { useMemo, useState, type MouseEvent } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { cn } from "@/utils/cn";
import { ImageZoom, RichText } from "./RichText";

const MATH_SPAN = /<span\b([^>]*\bdata-type="math"[^>]*)>(?:[\s\S]*?)<\/span>/g;
const IMG_TAG = /<img\b[^>]*>/gi;

function attr(attrs: string, name: string): string | null {
  const m = attrs.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? decodeEntities(m[1]) : null;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#x27;|&apos;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** One formula as HTML (KaTeX), or the LaTeX itself when it can't be drawn. */
export function mathToHtml(latex: string, display: boolean): string {
  try {
    // trust: false: no \href, \url or raw HTML from a formula.
    return katex.renderToString(latex, { displayMode: display, throwOnError: true, output: "html", trust: false });
  } catch {
    return `<code>${escapeHtml(latex)}</code>`;
  }
}

/**
 * Turns the editor's maths nodes (<span data-type="math" data-latex="…">) into drawn formulas and lets
 * wide tables scroll. The HTML itself was cleaned on the server when the question was saved.
 */
export function renderQuestionHtml(html: string): string {
  return html
    .replace(MATH_SPAN, (_, attrs: string) => {
      const latex = attr(attrs, "data-latex") ?? "";
      const display = attr(attrs, "data-display") === "true";
      return `<span class="${display ? "q-math-display" : "q-math-inline"}">${mathToHtml(latex, display)}</span>`;
    })
    // A picture resized from a side keeps the shape it was given (width × height), also when the
    // screen is narrower and it shrinks to fit.
    .replace(IMG_TAG, (tag) => {
      const w = Number(attr(tag, "width"));
      const h = Number(attr(tag, "height"));
      const sized = w > 0 && h > 0 && !/\bstyle=/.test(tag) ? tag.replace(/^<img\b/i, `<img style="aspect-ratio: ${w} / ${h}"`) : tag;
      // Pictures further down a long list load only when scrolled near (same look).
      return /\bloading=/.test(sized) ? sized : sized.replace(/^<img\b/i, '<img loading="lazy" decoding="async"');
    })
    .replace(/<table\b/g, '<div class="q-table-wrap"><table')
    .replace(/<\/table>/g, "</table></div>");
}

/** Only the pictures of a piece of rich text (shown with the Hindi text, which has none of its own). */
export function htmlImages(html: string | null | undefined): string {
  return html ? (html.match(IMG_TAG) ?? []).map((img) => `<p>${img}</p>`).join("") : "";
}

/**
 * Rich question text from the editor: formatting, lists, tables, maths and images.
 * With `zoom`, a click on a picture opens it full size (used for the question and the solution,
 * not inside answer tiles, where a click picks the answer).
 */
export function QuestionHtml({ html, className, zoom = true, compact = false, as: Tag = "div" }: { html: string; className?: string; zoom?: boolean; compact?: boolean; as?: "div" | "span" }) {
  const rendered = useMemo(() => renderQuestionHtml(html), [html]);
  const [open, setOpen] = useState<{ src: string; alt: string } | null>(null);
  const onClick = (e: MouseEvent<HTMLElement>) => {
    const target = e.target as HTMLElement;
    if (target.tagName !== "IMG") return;
    // Compact pictures always open big in a popup, and never pick the answer they sit in.
    if (!compact && !zoom) return;
    e.stopPropagation();
    e.preventDefault();
    const img = target as HTMLImageElement;
    setOpen({ src: img.src, alt: img.alt || "Image" });
  };
  return (
    <>
      <Tag translate="no" className={cn("q-html block", compact ? "q-compact" : zoom && "q-zoomable", className)} onClick={onClick} dangerouslySetInnerHTML={{ __html: rendered }} />
      {open && <ImageZoom src={open.src} alt={open.alt} onClose={() => setOpen(null)} />}
    </>
  );
}

/**
 * A question, option or solution as students see it: the editor's rich text when there is some,
 * otherwise the plain text (with $maths$). `hindi` is the Hindi text when the student reads in Hindi:
 * it is plain, so the rich text's pictures are shown under it.
 */
export function QuestionContent({
  html,
  text,
  hindi,
  className,
  zoom = true,
  compact = false,
  as: Tag = "div",
}: {
  html?: string | null;
  text: string | null | undefined;
  hindi?: string | null;
  className?: string;
  zoom?: boolean;
  /** Student screens: every picture one small size; a click opens it big in a popup, another click closes it. */
  compact?: boolean;
  /** "span" inside buttons and other inline-only places. */
  as?: "div" | "span";
}) {
  if (html && !hindi) return <QuestionHtml html={html} className={className} zoom={zoom} compact={compact} as={Tag} />;
  const pictures = htmlImages(html);
  if (!pictures) return <RichText as={Tag} text={hindi || text} className={className} />;
  return (
    <Tag className={cn("block", className)}>
      <RichText as={Tag} text={hindi || text} className="block" />
      <QuestionHtml html={pictures} zoom={zoom} compact={compact} className="mt-2" as={Tag} />
    </Tag>
  );
}
