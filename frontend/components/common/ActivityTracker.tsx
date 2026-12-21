"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "@/hooks/usePathname";
import { currentPath, flush, track } from "@/utils/tracker";
import { inAdminArea } from "@/utils/area";

const STACK_KEY = "ss_track_stack";
/** Staff clicks (the admin panel, served at the same /dashboard addresses) are not part of a student journey. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const ignored = (_path: string) => inAdminArea();

function readStack(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(STACK_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}
function writeStack(s: string[]) {
  try {
    sessionStorage.setItem(STACK_KEY, JSON.stringify(s.slice(-50)));
  } catch {
    /* private mode */
  }
}

/** Text that names a clicked element: aria-label, title or its visible text (short). */
function labelOf(el: Element): string {
  const aria = el.getAttribute("aria-label") || el.getAttribute("title");
  const text = aria || (el as HTMLElement).innerText || el.textContent || "";
  return text.replace(/\s+/g, " ").trim().slice(0, 80);
}

/**
 * Records the journey of every visitor and student (activity_logs):
 *  page view (with where they came from) → page leave (time spent) → back / forward → clicks on
 *  buttons, links and tabs → form submits → errors → page exit (tab closed). Nothing typed is recorded.
 */
export function ActivityTracker() {
  const pathname = usePathname();
  const page = useRef<{ path: string; since: number } | null>(null);
  const popped = useRef<"back" | "forward" | null>(null);

  // Page view / leave on every route change.
  useEffect(() => {
    const path = currentPath();
    const prev = page.current;
    if (prev && prev.path !== path && !ignored(prev.path)) {
      track({ category: "page", action: "leave", url: prev.path, durationMs: Date.now() - prev.since });
    }
    if (!ignored(path) && prev?.path !== path) {
      const external = document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer : undefined;
      track({ category: "page", action: "view", referrer: prev?.path ?? external ?? (document.referrer ? new URL(document.referrer).pathname : undefined), data: popped.current ? { via: popped.current } : undefined });
    }
    // Keep our own history to tell "back" from "forward".
    const stack = readStack();
    if (!popped.current && stack[stack.length - 1] !== path) writeStack([...stack, path]);
    popped.current = null;
    page.current = { path, since: Date.now() };
  }, [pathname]);

  useEffect(() => {
    const onPop = () => {
      const to = currentPath();
      const from = page.current?.path;
      const stack = readStack();
      const back = stack.length > 1 && stack[stack.length - 2] === to;
      popped.current = back ? "back" : "forward";
      if (back) writeStack(stack.slice(0, -1));
      else writeStack([...stack, to]);
      if (!(from && ignored(from)) && !ignored(to)) track({ category: "navigation", action: popped.current, url: to, referrer: from, label: `${from ?? "?"} → ${to}` });
    };

    const onClick = (e: MouseEvent) => {
      const path = currentPath();
      if (ignored(path)) return;
      const el = (e.target as Element | null)?.closest?.("a, button, [role='tab'], [role='menuitem'], [role='menuitemradio'], summary, label[for]");
      if (!el || el.closest("[data-no-track]")) return;
      const href = el instanceof HTMLAnchorElement ? el.getAttribute("href") : null;
      const kind = el instanceof HTMLAnchorElement ? "link" : el.getAttribute("role") ?? el.tagName.toLowerCase();
      track({ category: "click", action: kind, label: labelOf(el), data: href ? { href } : undefined });
    };

    const onSubmit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement;
      if (ignored(currentPath()) || form.closest("[data-no-track]")) return;
      const name = form.getAttribute("aria-label") || form.getAttribute("name") || form.id || form.querySelector("button[type='submit']")?.textContent?.trim() || "form";
      track({ category: "form", action: "submit", label: name.slice(0, 80) });
    };

    const onError = (e: ErrorEvent) => track({ category: "error", action: "script", status: "error", error: `${e.message} @ ${e.filename}:${e.lineno}` });
    const onRejection = (e: PromiseRejectionEvent) => track({ category: "error", action: "promise", status: "error", error: String(e.reason?.message ?? e.reason) });

    const onHide = () => {
      const p = page.current;
      if (p && !ignored(p.path)) track({ category: "page", action: "exit", url: p.path, durationMs: Date.now() - p.since });
      flush();
    };
    const onVisibility = () => document.visibilityState === "hidden" && flush();

    window.addEventListener("popstate", onPop);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("popstate", onPop);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return null;
}
