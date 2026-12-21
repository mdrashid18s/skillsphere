"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "@/hooks/usePathname";
import { Loader } from "./Feedback";
import { normalizePath } from "@/utils/paths";

/*
 * The loader that starts the moment something is clicked: a link, a sidebar item, a list row that opens a page.
 * It shows "Loading <what was clicked>…" in the middle of the screen right away, stays while the next page is
 * on its way and while that page still shows its own loader (marked data-page-loading), and goes when the page is ready.
 *
 * Links are caught by one click listener; code that opens a page with router.push uses useRouter from
 * hooks/useNavRouter, which starts the same loader with the label of what was just clicked.
 */

const START = "ss:nav-start";
const MAX_MS = 15000;
let lastClick: { label: string; at: number } = { label: "", at: 0 };

/** Start the loader for a page at `path` (a path that is the current one starts nothing). */
export function startNavLoader(path: string, label?: string) {
  if (typeof window === "undefined") return;
  const next = normalizePath(path.split(/[?#]/)[0] || window.location.pathname);
  if (next === normalizePath(window.location.pathname)) return;
  const recent = Date.now() - lastClick.at < 800 ? lastClick.label : "";
  window.dispatchEvent(new CustomEvent(START, { detail: label ?? recent }));
}

/** A short name for what was clicked: data-loading-label, else the first line of its text ("Tests Taken", "Md Rashid"). */
function labelOf(el: Element | null): string {
  if (!el) return "";
  const own = el.closest("[data-loading-label]")?.getAttribute("data-loading-label");
  if (own) return own;
  // The first real line: an avatar's initials ("J") and a student ID ("(SS-0033)", brackets too) are skipped.
  const clean =
    ((el as HTMLElement).innerText || el.textContent || "")
      .split("\n")
      .map((s) => s.replace(/\(?\bSS-[^\s)]+\)?/g, "").replace(/\s+/g, " ").trim())
      .find((s) => s.length > 2) ?? "";
  if (!clean || /^back$/i.test(clean) || clean.length > 40) return "";
  return clean;
}

const busy = () => !!document.querySelector("[data-page-loading]");

export function NavigationLoader() {
  const pathname = usePathname();
  const [label, setLabel] = useState<string | null>(null);
  const from = useRef<string>("");
  const timer = useRef<number | undefined>(undefined);

  // Remember what was clicked (for router.push), and start at once for a link to another page.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const row = target?.closest("a, button, tr, li, [role=button], [role=row]") ?? null;
      lastClick = { label: labelOf(row), at: Date.now() };
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      startNavLoader(url.pathname, labelOf(a));
    };
    const onStart = (e: Event) => {
      from.current = normalizePath(window.location.pathname);
      setLabel((e as CustomEvent<string>).detail || "");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setLabel(null), MAX_MS);
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener(START, onStart);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(START, onStart);
    };
  }, []);

  // The new page is here: keep the loader until the page's own loader has gone, then hide it.
  useEffect(() => {
    if (label === null || pathname === from.current) return;
    if (!busy()) {
      setLabel(null);
      return;
    }
    const obs = new MutationObserver(() => {
      if (!busy()) setLabel(null);
    });
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-page-loading"] });
    return () => obs.disconnect();
  }, [pathname, label]);

  // Browser back / forward never shows it.
  useEffect(() => {
    const off = () => setLabel(null);
    window.addEventListener("popstate", off);
    return () => window.removeEventListener("popstate", off);
  }, []);

  if (label === null) return null;
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-surface" aria-live="polite">
      <Loader label={label ? `Loading ${label}…` : "Loading…"} />
    </div>
  );
}
