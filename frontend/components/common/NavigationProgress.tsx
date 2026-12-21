"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { usePathname } from "@/hooks/usePathname";
import { normalizePath } from "@/utils/paths";

/** Longest the bar stays if a page never arrives (or a click was not a navigation after all). */
const GIVE_UP_MS = 12000;

/**
 * Instant feedback for every link: the moment an internal link is clicked, a thin bar runs along the
 * top edge of the screen until the new page is shown. Without it a tap on a menu link (e.g. in the
 * phone menu, which closes at once) shows nothing until the next page is ready, and feels broken.
 * Only the bar: no "Loading…" badge over the page. Mounted once in the root layout, inside <Suspense>.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [active, setActive] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setActive(false);
  };

  // The new page is shown: done.
  useEffect(stop, [pathname, search]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      // A button inside a link card (e.g. an "i" tooltip) does its own thing and does not open the link.
      const button = (e.target as Element).closest("button");
      if (button && a.contains(button)) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      // The same page (or only a #section of it): nothing to wait for.
      if (normalizePath(url.pathname) === normalizePath(window.location.pathname) && url.search === window.location.search) return;
      if (timer.current) clearTimeout(timer.current);
      setActive(true);
      timer.current = setTimeout(stop, GIVE_UP_MS);
    };
    // Capture phase: runs before the link's own handler, and before anything inside stops the click.
    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  if (!active) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[300] h-[3px] overflow-hidden print:hidden" role="progressbar" aria-label="Loading the page">
      <div className="nav-progress-bar h-full bg-gradient-to-r from-royal-500 via-accent-400 to-royal-600 shadow-[0_0_8px_rgba(62,85,200,0.55)]" />
    </div>
  );
}
