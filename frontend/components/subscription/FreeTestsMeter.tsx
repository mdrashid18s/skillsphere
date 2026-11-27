import Link from "next/link";
import { Check, Crown, GraduationCap, Sparkles, Trophy } from "lucide-react";
import type { AccessSummary } from "@/types/subscription";
import { cn } from "@/utils/cn";

/**
 * The free-test allowance at a glance: one ticket per free test (used ones ticked), the number left
 * in large type, which track they belong to, and the next step when they are used up.
 */
export function FreeTestsMeter({ summary, compact = false }: { summary: AccessSummary; compact?: boolean }) {
  const { freeTestLimit: limit, freeUsed: used, freeRemaining: left, freeTrack: track } = summary;
  const over = left === 0;
  const hasPackage = summary.active.length > 0;
  const TrackIcon = track === "entrance" ? Trophy : track === "class" ? GraduationCap : Sparkles;
  const trackLabel = track === "entrance" ? "Entrance Exams" : track === "class" ? "Classes" : "Classes or Entrance: your first test decides";

  return (
    <div className={cn("rounded-2xl border bg-white p-5", over && !hasPackage ? "border-danger-500/30" : "border-navy-100", !compact && "shadow-card")}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-navy-400">Free tests</p>
          <p className="mt-1 font-display text-4xl font-bold leading-none tabular-nums text-navy-900">
            {left}
            <span className="ml-1.5 text-base font-medium text-navy-400">of {limit} left</span>
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-navy-700 ring-1 ring-inset ring-navy-100">
          <TrackIcon className="h-3.5 w-3.5 text-accent-600" /> {track ? (track === "entrance" ? "Entrance" : "Class") : "Not started"}
        </span>
      </div>

      {/* One ticket per free test. */}
      <div className="mt-4 flex gap-1.5" aria-label={`${used} of ${limit} free tests used`}>
        {Array.from({ length: Math.min(limit, 10) }, (_, i) => {
          const isUsed = i < used;
          return (
            <span
              key={i}
              className={cn(
                "flex h-9 flex-1 items-center justify-center rounded-lg border text-xs font-bold tabular-nums transition",
                isUsed ? "border-accent-300 bg-[linear-gradient(135deg,#F3E2B5,#D9B866)] text-navy-900" : "border-dashed border-navy-200 bg-surface text-navy-400",
              )}
            >
              {isUsed ? <Check className="h-4 w-4" strokeWidth={3} /> : i + 1}
            </span>
          );
        })}
      </div>

      <p className="mt-3 text-sm text-navy-500">{trackLabel}</p>

      {over && !hasPackage ? (
        <div className="mt-4 flex flex-col gap-2 rounded-xl bg-danger-50 p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-semibold text-danger-700">Free tests are over. Please subscribe for more tests.</p>
          <Link href="/subscription" className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-white hover:bg-navy-800">
            <Crown className="h-3.5 w-3.5 text-accent-300" /> Subscribe now
          </Link>
        </div>
      ) : !over ? (
        <p className="mt-3 text-xs text-navy-400">5 free tests available for both school classes and entrance exams.</p>
      ) : null}
    </div>
  );
}
