"use client";

import { useSite } from "@/contexts/SiteContext";
import Link from "next/link";
import { ChevronRight, Timer } from "lucide-react";
import type { AttemptListItem } from "@/types/test";
import { Badge } from "@/components/common/Badge";
import { formatDuration, formatRelative } from "@/utils/format";

export function accuracyTone(acc: number): "success" | "warning" | "danger" {
  return acc >= 70 ? "success" : acc >= 50 ? "warning" : "danger";
}

export function RecentResults({ items }: { items: AttemptListItem[] }) {
  const { href } = useSite();
  return (
    <ul className="divide-y divide-navy-100">
      {items.map((r) => (
        <li key={r.id}>
          <Link href={href(r.status === "in_progress" ? `/test/${r.id}` : `/results/${r.id}`)} className="group -mx-2 flex items-center gap-4 rounded-xl px-2 py-3 transition hover:bg-navy-50/70">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy-50 font-display text-sm font-bold tabular-nums text-navy-800">{Math.round(r.accuracy)}%</div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-navy-900">{r.title}</p>
              <p className="mt-0.5 flex items-center gap-2 text-xs text-navy-500">
                {r.status === "in_progress" ? (
                  <span className="inline-flex items-center gap-1 text-primary-700">
                    <Timer className="h-3 w-3" /> In progress
                  </span>
                ) : (
                  <>
                    {formatRelative(r.submittedAt ?? r.startedAt)} · {formatDuration(r.durationSeconds)}
                  </>
                )}
              </p>
            </div>
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold tabular-nums text-navy-900">
                {r.score}
                <span className="text-navy-400">/{r.maxScore}</span>
              </p>
              {r.status !== "in_progress" && (
                <Badge tone={accuracyTone(r.accuracy)} className="mt-1">
                  {r.accuracy >= 70 ? "Strong" : r.accuracy >= 50 ? "Fair" : "Needs work"}
                </Badge>
              )}
            </div>
            <ChevronRight className="h-4 w-4 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-navy-500" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
