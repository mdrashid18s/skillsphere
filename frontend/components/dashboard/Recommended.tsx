"use client";

import { useSite } from "@/contexts/SiteContext";
import Link from "next/link";
import { ArrowUpRight, Flame, Sprout, TrendingUp } from "lucide-react";
import type { RecommendedTest } from "@/types/dashboard";
import { selectionToQuery } from "@/utils/selection";

const HINT = {
  "Build foundations": { icon: Sprout, cls: "bg-success-50 text-success-700" },
  "Level up": { icon: TrendingUp, cls: "bg-primary-50 text-primary-700" },
  Challenge: { icon: Flame, cls: "bg-violet-50 text-violet-700" },
} as const;

export function Recommended({ items }: { items: RecommendedTest[] }) {
  const { href } = useSite();
  return (
    <ul className="grid gap-3">
      {items.map((r) => {
        const h = HINT[r.difficultyHint];
        return (
          <li key={r.id}>
            <Link href={href(`/test/start?${selectionToQuery(r.selection)}`)} className="group flex items-start gap-3 rounded-xl border border-navy-100 p-3.5 transition hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-soft">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${h.cls}`}>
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
              <ArrowUpRight className="h-4 w-4 shrink-0 text-navy-300 transition group-hover:text-primary-700" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
