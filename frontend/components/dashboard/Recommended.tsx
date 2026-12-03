"use client";

import { useSite } from "@/contexts/SiteContext";
import Link from "next/link";
import { ArrowUpRight, Flame, Sprout, TrendingUp } from "lucide-react";
import type { RecommendedTest } from "@/types/dashboard";
import { selectionToQuery } from "@/utils/selection";

/** Each kind has its own tone (see globals.css): green to build foundations, blue to level up, orange for a challenge. */
const HINT = {
  "Build foundations": { icon: Sprout, tone: "tone-success" },
  "Level up": { icon: TrendingUp, tone: "tone-info" },
  Challenge: { icon: Flame, tone: "tone-orange" },
} as const;

/** Recommended tests; `wide` lays them out in columns (full-width card). */
export function Recommended({ items, wide = false }: { items: RecommendedTest[]; wide?: boolean }) {
  const { href } = useSite();
  return (
    <ul className={wide ? "grid gap-3 sm:grid-cols-2 xl:grid-cols-3" : "grid gap-3"}>
      {items.map((r) => {
        const h = HINT[r.difficultyHint];
        return (
          <li key={r.id} className="flex">
            <Link
              href={href(`/test/start?${selectionToQuery(r.selection)}`)}
              className={`group flex w-full items-start gap-3 rounded-xl border border-navy-100 p-3.5 transition hover:-translate-y-0.5 hover:border-[var(--tone-ring)] hover:shadow-soft ${h.tone}`}
            >
              {/* Pale tile in the item's tone; fills with the tone when this item (not the whole card) is hovered.
                  Flex-centred on purpose: the global card-icon rule would fill all three at once. */}
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--tone-bg)] text-[color:var(--tone-fg)] shadow-[inset_0_0_0_1px_var(--tone-ring)] transition-colors duration-200 group-hover:bg-[var(--tone-solid)] group-hover:text-white group-hover:shadow-[inset_0_0_0_1px_var(--tone-solid)]">
                <h.icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                  <span className="truncate">{r.title}</span>
                </p>
                <p className="text-xs text-navy-500">
                  {r.subject} · {r.difficultyHint}
                </p>
                <p className="mt-1.5 text-xs text-navy-600">{r.reason}</p>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-navy-300 transition group-hover:text-[color:var(--tone-fg)]" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
