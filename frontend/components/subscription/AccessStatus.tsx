"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Crown } from "lucide-react";
import type { AccessSummary, PlanCategory } from "@/types/subscription";
export const TRACK_LABEL: Record<PlanCategory, string> = { class: "Classes", entrance: "Entrance Exams" };

/** One-line explanation of the free-test rule: the free tests work for any class or entrance exam. */
export function freeTestsNote(s: AccessSummary): string {
  return `Your ${s.freeTestLimit} free tests work for any class or entrance exam. After that, tests come with a package.`;
}

/** The student's active and pending plans (free tests and referrals live in My profile). */
export function AccessStatus({ summary }: { summary: AccessSummary }) {
  const hasActive = summary.active.length > 0;
  const hasPending = summary.pending.length > 0;

  return (
    <div>
      <div className="flex flex-col justify-between rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
        <div>
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-royal-700">
              <Crown className="h-4 w-4 text-royal-500" /> My Plans
            </p>
            {hasActive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> Active
              </span>
            )}
          </div>

          {hasActive || hasPending ? (
            <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
              {summary.active.map((s) => {
                const total = s.testCount ?? 100;
                const used = s.testsUsed ?? 0;
                const left = s.testsLeft ?? (total - used);
                const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;

                return (
                  <div key={s.id} className="min-w-0 rounded-xl border border-navy-100 bg-navy-50/50 p-3 sm:p-3.5">
                    <div className="flex flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-2">
                      <span className="break-words font-display text-[14.5px] font-bold leading-snug text-navy-950 sm:text-base">{s.planName}</span>
                      <span className="text-xs font-bold tabular-nums text-royal-700">
                        {s.testsLeft === null ? "Unlimited tests" : `${left} of ${total} left`}
                      </span>
                    </div>

                    {/* Progress Bar */}
                    {s.testsLeft !== null && (
                      <div className="mt-2.5">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-navy-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-accent-400 to-accent-500 transition-all duration-500"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                        <div className="mt-1.5 flex flex-wrap justify-between gap-x-2 text-[11px] text-navy-400">
                          <span>{used} tests completed</span>
                          <span>{pct}% used</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {summary.pending.map((s) => (
                // Only manual requests and online payments that got stuck reach this list (failed or cancelled ones don't).
                <div key={s.id} className="col-span-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl border border-navy-100 bg-amber-50/50 p-3 text-xs sm:col-span-1">
                  <span className="min-w-0">
                    <span className="block font-semibold text-navy-900">{s.planName}</span>
                    {s.awaiting === "payment" && <span className="mt-0.5 block text-[11.5px] text-navy-500">Your payment is being confirmed by the bank. If it doesn’t go through, the money is returned.</span>}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 font-bold text-amber-700">
                    <Clock className="h-3 w-3" /> Awaiting approval
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 text-center py-4">
              <p className="text-sm font-semibold text-navy-800">No active package yet</p>
              <p className="mt-1 text-xs text-navy-500">
                You are using your free tests. See how many are left in My profile.
              </p>
            </div>
          )}
        </div>

        {/* Action Link at Bottom */}
        <div className="mt-4 pt-3 border-t border-navy-100 flex items-center justify-between gap-3">
          <span className="min-w-0 text-xs text-navy-500">
            {hasActive ? "Package tests are ready to attempt" : "Need more tests?"}
          </span>
          {hasActive ? (
            <Link
              href="/dashboard/tests"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-bold text-navy-900 hover:text-royal-700 transition"
            >
              Start a test <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <a
              href="#packages"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-bold text-royal-700 hover:underline"
            >
              View packages <ArrowRight className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
