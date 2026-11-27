"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Crown } from "lucide-react";
import type { AccessSummary, PlanCategory } from "@/types/subscription";
import { FreeTestsMeter } from "./FreeTestsMeter";

export const TRACK_LABEL: Record<PlanCategory, string> = { class: "Classes", entrance: "Entrance Exams" };

/** One-line explanation of the free-test rule for the current student. */
export function freeTestsNote(s: AccessSummary): string {
  if (!s.freeTrack) return `Choose class or entrance — your first test decides which track your ${s.freeTestLimit} free tests are for.`;
  const other = s.freeTrack === "class" ? "Entrance" : "Class";
  return `Your free tests are for ${TRACK_LABEL[s.freeTrack].toLowerCase()}. ${other} tests need a plan.`;
}

/** Free tests (one track, chosen by the first test) plus the student's active and pending plans. */
export function AccessStatus({ summary }: { summary: AccessSummary }) {
  const hasActive = summary.active.length > 0;
  const hasPending = summary.pending.length > 0;

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <FreeTestsMeter summary={summary} />

      <div className="flex flex-col justify-between rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
        <div>
          <div className="flex items-center justify-between">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent-700">
              <Crown className="h-4 w-4 text-accent-500" /> My Plans
            </p>
            {hasActive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" /> Active
              </span>
            )}
          </div>

          {hasActive || hasPending ? (
            <div className="mt-3.5 space-y-3">
              {summary.active.map((s) => {
                const total = s.testCount ?? 100;
                const used = s.testsUsed ?? 0;
                const left = s.testsLeft ?? (total - used);
                const pct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;

                return (
                  <div key={s.id} className="rounded-xl border border-navy-100 bg-navy-50/50 p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="font-display text-base font-bold text-navy-950">{s.planName}</span>
                      <span className="text-xs font-bold tabular-nums text-accent-700">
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
                        <div className="mt-1.5 flex justify-between text-[11px] text-navy-400">
                          <span>{used} tests completed</span>
                          <span>{pct}% used</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {summary.pending.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-xl border border-navy-100 bg-amber-50/50 p-3 text-xs">
                  <span className="font-semibold text-navy-900">{s.planName}</span>
                  <span className="flex items-center gap-1 font-bold text-amber-700">
                    <Clock className="h-3 w-3" /> Awaiting approval
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-4 text-center py-4">
              <p className="text-sm font-semibold text-navy-800">No active package yet</p>
              <p className="mt-1 text-xs text-navy-500">
                You are currently using your free mock tests allowance.
              </p>
            </div>
          )}
        </div>

        {/* Action Link at Bottom */}
        <div className="mt-4 pt-3 border-t border-navy-100 flex items-center justify-between">
          <span className="text-xs text-navy-500">
            {hasActive ? "Package tests are ready to attempt" : "Need more tests?"}
          </span>
          {hasActive ? (
            <Link
              href="/dashboard/tests"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-navy-900 hover:text-accent-700 transition"
            >
              Start a test <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : (
            <a
              href="#packages"
              className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-700 hover:underline"
            >
              View packages <ArrowRight className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
