"use client";

import Link from "next/link";
import { ArrowRight, Clock, Crown } from "lucide-react";
import type { AccessSummary, PlanCategory } from "@/types/subscription";
export const TRACK_LABEL: Record<PlanCategory, string> = { class: "Classes", entrance: "Entrance Exams" };

/** One-line explanation of the free-test rule: the free tests work for any class or entrance exam. */
export function freeTestsNote(s: AccessSummary): string {
  return `Your ${s.freeTestLimit} free tests work for any class or entrance exam. After that, tests come with a package.`;
}

/** The student's active and pending plans, compact: one slim tile per plan (free tests live in My profile). */
export function AccessStatus({ summary }: { summary: AccessSummary }) {
  const hasActive = summary.active.length > 0;
  const hasPending = summary.pending.length > 0;

  return (
    <div className="rounded-2xl border border-navy-100 bg-white p-3 shadow-card sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-navy-900">
          <Crown className="h-4 w-4 text-royal-600" /> Active plans
          {hasActive && <span className="rounded-full bg-success-50 px-1.5 text-[11px] font-bold tabular-nums text-success-700">{summary.active.length}</span>}
        </p>
        {hasActive ? (
          <Link href="/test/start" className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-royal-700 hover:text-royal-900">
            Start a test <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        ) : (
          <a href="#packages" className="inline-flex shrink-0 items-center gap-1 text-[12.5px] font-semibold text-royal-700 hover:underline">
            View packages <ArrowRight className="h-3.5 w-3.5" />
          </a>
        )}
      </div>

      {hasActive || hasPending ? (
        <div className="mt-2.5 grid grid-cols-2 gap-2 lg:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          {summary.active.map((s) => {
            const total = s.testCount ?? 100;
            const used = s.testsUsed ?? 0;
            const left = s.testsLeft ?? total - used;
            const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
            return (
              <div key={s.id} className="min-w-0 rounded-xl border border-navy-100 bg-navy-50/50 px-2.5 py-2 sm:px-3">
                <p className="break-words text-[13px] font-semibold leading-tight text-navy-950 sm:truncate sm:text-[13.5px]" title={s.planName}>
                  {s.planName}
                </p>
                {s.testsLeft === null ? (
                  <p className="mt-0.5 text-[11.5px] font-semibold text-royal-700">Unlimited tests</p>
                ) : (
                  <>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-navy-100">
                      <div className="h-full rounded-full bg-accent-400" style={{ width: `${Math.max(4, pct)}%` }} />
                    </div>
                    <p className="mt-1 flex justify-between gap-2 text-[11.5px] tabular-nums text-navy-500">
                      <span className="font-semibold text-royal-700">{left} left</span>
                      <span>
                        {used}/{total} used
                      </span>
                    </p>
                  </>
                )}
              </div>
            );
          })}

          {summary.pending.map((s) => (
            // Only manual requests and online payments that got stuck reach this list (failed or cancelled ones don't).
            <div key={s.id} className="col-span-2 flex items-center justify-between gap-3 rounded-xl border border-navy-100 bg-amber-50/50 px-2.5 py-2 text-xs sm:col-span-1 sm:px-3">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-navy-900">{s.planName}</span>
                {s.awaiting === "payment" && <span className="block text-[11.5px] text-navy-500">Payment confirming</span>}
              </span>
              <span className="flex shrink-0 items-center gap-1 font-bold text-amber-700">
                <Clock className="h-3 w-3" /> Awaiting
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-[12.5px] text-navy-500">No package yet</p>
      )}
    </div>
  );
}
