"use client";

import { useSite } from "@/contexts/SiteContext";
import Link from "next/link";
import { ChevronRight, Timer } from "lucide-react";
import type { AttemptListItem } from "@/types/test";
import { Badge } from "@/components/common/Badge";
import { formatDuration, formatOneDecimal, formatRelative } from "@/utils/format";

export function scoreTone(pct: number): "success" | "warning" | "danger" {
  return pct >= 70 ? "success" : pct >= 40 ? "warning" : "danger";
}

export function scoreBadgeText(pct: number): string {
  if (pct >= 80) return "Strong";
  if (pct >= 60) return "Proficient";
  if (pct >= 40) return "Progressing";
  return "Needs attention";
}

export const accuracyTone = scoreTone;

const RING_STYLE: Record<"success" | "warning" | "danger" | "progress", { arc: string; track: string; text: string }> = {
  success: { arc: "#059669", track: "#D1FAE5", text: "text-success-700" },
  warning: { arc: "#D97706", track: "#FEF3C7", text: "text-warning-700" },
  danger: { arc: "#DC2626", track: "#FEE2E2", text: "text-danger-700" },
  progress: { arc: "#2563EB", track: "#DBEAFE", text: "text-primary-700" },
};

function ScoreProgressCircle({ pct, inProgress }: { pct: number; inProgress: boolean }) {
  const tone = inProgress ? "progress" : scoreTone(pct);
  const s = RING_STYLE[tone];
  const size = 48;
  const stroke = 4;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));

  return (
    <div className="relative grid h-12 w-12 shrink-0 place-items-center" aria-hidden>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.track} strokeWidth={stroke} />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={s.arc}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - clamped / 100)}
          />
        )}
      </svg>
      <span className={`absolute font-display text-[11.5px] font-bold tabular-nums leading-none ${s.text}`}>
        {formatOneDecimal(pct)}%
      </span>
    </div>
  );
}

/** `cards`: each test its own card with a small gap (My Tests); otherwise rows with dividers inside a card. */
export function RecentResults({ items, cards = false }: { items: AttemptListItem[]; cards?: boolean }) {
  const { href } = useSite();
  return (
    <ul className={cards ? "space-y-2" : "divide-y divide-navy-100"}>
      {items.map((r) => {
        const pct = r.maxScore > 0 ? (Math.max(0, r.score) / r.maxScore) * 100 : 0;
        return (
          <li key={r.id} className={cards ? "rounded-2xl border border-navy-100 bg-white shadow-card transition hover:border-navy-200" : undefined}>
            {/* A test still running is shown but not opened from here: there is no resuming. */}
            <Link
              href={r.status === "in_progress" ? "#" : href(`/results/${r.id}`)}
              onClick={r.status === "in_progress" ? (e) => e.preventDefault() : undefined}
              aria-disabled={r.status === "in_progress" || undefined}
              className={
                cards
                  ? "group flex items-center gap-3 rounded-2xl p-3 transition hover:bg-navy-50/50 sm:gap-4 sm:px-4"
                  : "group -mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-navy-50/70 sm:gap-4"
              }
            >
              <ScoreProgressCircle pct={pct} inProgress={r.status === "in_progress"} />
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold leading-snug text-navy-900 sm:line-clamp-1">{r.title}</p>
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
                  <Badge tone={scoreTone(pct)} className="mt-1">
                    {scoreBadgeText(pct)}
                  </Badge>
                )}
              </div>
              <ChevronRight className="h-4 w-4 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-navy-500" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
