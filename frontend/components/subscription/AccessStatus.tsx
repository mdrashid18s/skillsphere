"use client";

import { Crown } from "lucide-react";
import type { AccessSummary, PlanCategory } from "@/types/subscription";
import { FreeTestsMeter } from "./FreeTestsMeter";

export const TRACK_LABEL: Record<PlanCategory, string> = { class: "Class tests", entrance: "Entrance tests" };

/** One-line explanation of the free-test rule for the current student. */
export function freeTestsNote(s: AccessSummary): string {
  if (!s.freeTrack) return `Choose class or entrance — your first test decides which track your ${s.freeTestLimit} free tests are for.`;
  const other = s.freeTrack === "class" ? "Entrance" : "Class";
  return `Your free tests are for ${TRACK_LABEL[s.freeTrack].toLowerCase()}. ${other} tests need a plan.`;
}

/** Free tests (one track, chosen by the first test) plus the student's active and pending plans. */
export function AccessStatus({ summary }: { summary: AccessSummary }) {
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <FreeTestsMeter summary={summary} />

      <div className="rounded-2xl border border-navy-900 bg-navy-900 p-5 text-white shadow-card">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-accent-300">
          <Crown className="h-3.5 w-3.5" /> My plans
        </p>
        {summary.active.length || summary.pending.length ? (
          <ul className="mt-3 space-y-1.5 text-sm">
            {summary.active.map((s) => (
              <li key={s.id} className="flex justify-between gap-3">
                <span className="font-semibold">{s.planName}</span>
                <span className="text-navy-300">{s.testsLeft === null ? "unlimited" : `${s.testsLeft} of ${s.testCount} tests left`}</span>
              </li>
            ))}
            {summary.pending.map((s) => (
              <li key={s.id} className="flex justify-between gap-3">
                <span className="font-semibold">{s.planName}</span>
                <span className="text-accent-300">awaiting approval</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-navy-200">No package yet. Use your free tests, then pick a package of tests and notes for your exam or class.</p>
        )}
      </div>
    </div>
  );
}
