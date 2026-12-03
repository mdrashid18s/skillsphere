"use client";

import { useEffect, useState } from "react";
import { cn } from "@/utils/cn";

/**
 * "On this page" list for the policy pages. It stays on screen (sticky) while the sections scroll,
 * and the section being read is filled in the theme colour.
 */
export function LegalToc({ titles }: { titles: string[] }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onScroll = () => {
      const ids = titles.map((_, i) => document.getElementById(`s${i + 1}`));
      // At the very bottom the last section can't reach the top, so pick it outright.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        setActive(titles.length - 1);
        return;
      }
      // The current section: the last one whose heading has passed just below the navbar.
      let current = 0;
      ids.forEach((el, i) => {
        if (el && el.getBoundingClientRect().top <= 140) current = i;
      });
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [titles]);

  return (
    <nav aria-label="On this page" className="sticky top-24 hidden self-start rounded-2xl border border-navy-100 bg-white p-4 shadow-card lg:block">
      <p className="px-3 pb-1 pt-1 text-xs font-bold uppercase tracking-[0.16em] text-navy-400">On this page</p>
      <ol className="mt-2 space-y-1 text-[15px]">
        {titles.map((t, i) => {
          const on = i === active;
          return (
            <li key={t}>
              <a
                href={`#s${i + 1}`}
                onClick={() => setActive(i)}
                aria-current={on ? "true" : undefined}
                className={cn(
                  "relative flex items-baseline gap-3 rounded-lg px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
                  on ? "bg-accent-50 font-semibold text-navy-900" : "text-navy-600 hover:bg-navy-50 hover:text-navy-900",
                )}
              >
                {/* Theme-blue bar on the left of the section being read. */}
                <span className={cn("absolute inset-y-1.5 left-0 w-[3px] rounded-full transition-colors", on ? "bg-accent-400" : "bg-transparent")} aria-hidden />
                <span className={cn("w-5 shrink-0 text-xs font-bold tabular-nums", on ? "text-accent-400" : "text-navy-400")}>{String(i + 1).padStart(2, "0")}</span>
                <span>{t}</span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
