"use client";

import { useEffect } from "react";
import { usePrefs } from "@/contexts/PreferencesContext";
import { HI_PATTERNS, HI_PHRASES } from "@/utils/hiPhrases";
import { HI_PATTERNS_MORE, HI_PHRASES_MORE } from "@/utils/hiPhrases.more";

/** Straight and curly apostrophes / quotes are matched the same; spaces are collapsed. */
const norm = (s: string) => s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

const ALL = Object.entries({ ...HI_PHRASES, ...HI_PHRASES_MORE });
const PATTERNS = [...HI_PATTERNS, ...HI_PATTERNS_MORE];
const DICT = new Map<string, string>(ALL.map(([k, v]) => [norm(k), v]));
/** "Sign In" and "Sign in" are the same text: second lookup ignores case. */
const DICT_CI = new Map<string, string>(ALL.map(([k, v]) => [norm(k).toLowerCase(), v]));

function toHindi(text: string): string | null {
  const key = norm(text);
  if (!key || !/[A-Za-z]/.test(key)) return null;
  const hit = DICT.get(key) ?? DICT_CI.get(key.toLowerCase());
  if (hit !== undefined) return hit;
  for (const [re, out] of PATTERNS) if (re.test(key)) return key.replace(re, out);
  // "· Class tests", "Subject:", "(optional)": translate the words and keep the punctuation around them.
  const m = key.match(/^([·•—–:(\s]*)(.*?)([·•—–:).,\s]*)$/);
  if (m && (m[1] || m[3]) && m[2] && m[2] !== key) {
    const inner = toHindi(m[2]);
    if (inner !== null) return m[1] + inner + m[3];
  }
  return null;
}

const ATTRS = ["placeholder", "title", "aria-label", "alt"] as const;
const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "CODE", "PRE", "OPTION_SKIP"]);

/** Original English of every text node / attribute we changed, and what we wrote, so React updates and switching back work. */
const textOrig = new WeakMap<Text, { en: string; hi: string }>();
const attrOrig = new WeakMap<Element, Map<string, { en: string; hi: string }>>();

function skipped(el: Element | null): boolean {
  for (let e = el; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.getAttribute("translate") === "no" || e.hasAttribute("data-no-translate") || (e as HTMLElement).isContentEditable) return true;
    if (e.classList?.contains("katex")) return true;
  }
  return false;
}

function translateText(node: Text) {
  const value = node.nodeValue ?? "";
  const known = textOrig.get(node);
  // React changed the text since we translated it: that new value is the English.
  const en = known && value === known.hi ? known.en : value;
  const hi = toHindi(en);
  if (hi === null) {
    textOrig.delete(node);
    return;
  }
  const lead = en.match(/^\s*/)?.[0] ?? "";
  const trail = en.match(/\s*$/)?.[0] ?? "";
  const out = lead + hi + trail;
  textOrig.set(node, { en, hi: out });
  if (value !== out) node.nodeValue = out;
}

function translateAttrs(el: Element) {
  for (const a of ATTRS) {
    const value = el.getAttribute(a);
    if (value === null) continue;
    let map = attrOrig.get(el);
    const known = map?.get(a);
    const en = known && value === known.hi ? known.en : value;
    const hi = toHindi(en);
    if (hi === null) continue;
    if (!map) attrOrig.set(el, (map = new Map()));
    map.set(a, { en, hi });
    if (value !== hi) el.setAttribute(a, hi);
  }
}

/** A text box: its placeholder / title are translated, never what the person typed. */
const isTextBox = (el: Element) => el.tagName === "TEXTAREA";

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (!skipped(root.parentElement)) translateText(root as Text);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  if (isTextBox(root as Element)) {
    if (!skipped((root as Element).parentElement)) translateAttrs(root as Element);
    return;
  }
  if (skipped(root as Element)) return;
  translateAttrs(root as Element);
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => {
      if (n.nodeType !== Node.ELEMENT_NODE) return NodeFilter.FILTER_ACCEPT;
      if (isTextBox(n as Element)) {
        translateAttrs(n as Element);
        return NodeFilter.FILTER_REJECT;
      }
      return skipped(n as Element) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) translateText(n as Text);
    else translateAttrs(n as Element);
  }
}

/** Puts the English back (switching to English). */
function restore(root: Node) {
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n: Node | null = root; n; n = tw.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) {
      const t = n as Text;
      const k = textOrig.get(t);
      if (k && t.nodeValue === k.hi) t.nodeValue = k.en;
      textOrig.delete(t);
    } else if (n.nodeType === Node.ELEMENT_NODE) {
      const map = attrOrig.get(n as Element);
      map?.forEach((k, a) => (n as Element).getAttribute(a) === k.hi && (n as Element).setAttribute(a, k.en));
      attrOrig.delete(n as Element);
    }
  }
}

/**
 * Hindi for the whole site: while हिंदी is chosen, every UI text on screen (buttons, headings,
 * forms, tables, placeholders, popups) is swapped for its Hindi from utils/hiPhrases.ts, including
 * text that appears later. Only the text of existing nodes is changed (no nodes added or removed),
 * so React keeps working normally. Mark content that must stay as written with translate="no".
 */
export function AutoTranslate() {
  const { locale } = usePrefs();

  useEffect(() => {
    if (locale !== "hi") {
      restore(document.body);
      return;
    }
    walk(document.body);
    let pending = new Set<Node>();
    let frame = 0;
    const flush = () => {
      frame = 0;
      const nodes = pending;
      pending = new Set();
      nodes.forEach((n) => n.isConnected && walk(n));
    };
    const observer = new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "characterData") pending.add(r.target);
        else if (r.type === "attributes") pending.add(r.target);
        else r.addedNodes.forEach((n) => pending.add(n));
      }
      if (!frame) frame = requestAnimationFrame(flush);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [locale]);

  return null;
}
