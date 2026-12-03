import Link from "next/link";
import { ArrowRight, Crown, Sparkles } from "lucide-react";
import type { AccessSummary } from "@/types/subscription";
import { cn } from "@/utils/cn";

/**
 * The free-test allowance at a glance, kept compact: a small ring with the tests left in the middle,
 * a slim segmented line (one segment per free test: left = green, used = grey), and one status line.
 * When they're used up (and there's no package) the line turns into a subscribe prompt.
 * Free tests work for any class or exam.
 */
export function FreeTestsMeter({ summary, compact = false }: { summary: AccessSummary; compact?: boolean }) {
  const { freeTestLimit: limit, freeUsed: used, freeRemaining: left } = summary;
  const over = left === 0;
  const hasPackage = summary.active.length > 0;
  const blocked = over && !hasPackage;

  // Ring: share of the allowance still left.
  const size = 64;
  const stroke = 6;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const leftShare = limit ? Math.max(0, Math.min(1, left / limit)) : 0;
  const ringColor = blocked ? "#DC2626" : left <= 1 ? "#D97706" : "#10B981";
  const segments = Math.min(limit, 20);

  return (
    <div className={cn("rounded-2xl border bg-white p-5", blocked ? "border-danger-100" : "border-navy-100", !compact && "no-hover shadow-card")}>
      <div className="flex items-center gap-4">
        <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${left} of ${limit} free tests left`}>
          <svg width={size} height={size} className="-rotate-90">
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E8EBF1" strokeWidth={stroke} />
            <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ringColor} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - leftShare)} className="transition-[stroke-dashoffset] duration-700" />
          </svg>
          <span className="absolute inset-0 grid place-items-center font-display text-[20px] font-bold tabular-nums text-navy-900">{left}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[14px] font-semibold text-navy-900">
              Free tests <span className="font-normal text-navy-500">· {left} of {limit} left</span>
            </p>
            <span className="inline-flex items-center gap-1 rounded-full bg-royal-50 px-2 py-0.5 text-[11.5px] font-medium text-royal-700 ring-1 ring-inset ring-royal-100">
              <Sparkles className="h-3 w-3" /> Class or entrance
            </span>
          </div>

          {/* One slim segment per free test: left = green, used = grey. */}
          <div className="mt-2.5 flex gap-1" aria-hidden>
            {Array.from({ length: segments }, (_, i) => (
              <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < used ? "bg-navy-200" : blocked ? "bg-danger-300" : "bg-success-500")} />
            ))}
          </div>
          <p className="mt-1.5 text-[12px] text-navy-500">
            {used} used · {left} left
          </p>
        </div>
      </div>

      {blocked ? (
        <div className="mt-4 flex flex-col gap-2.5 rounded-xl bg-danger-50 px-3.5 py-2.5 ring-1 ring-inset ring-danger-100 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] font-medium text-danger-700">Your free tests are used up. Subscribe to keep practising.</p>
          <Link href="/subscription" className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-accent-400 px-3 py-1.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#28335A]">
            <Crown className="h-3.5 w-3.5" /> Subscribe <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : over ? (
        <p className="mt-3 border-t border-navy-100 pt-3 text-[12.5px] text-navy-500">Free tests used. Your package covers your tests from here.</p>
      ) : (
        <p className="mt-3 border-t border-navy-100 pt-3 text-[12.5px] text-navy-500">Use them for any class or entrance exam.</p>
      )}
    </div>
  );
}
