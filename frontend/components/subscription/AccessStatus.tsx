"use client";

import { Crown, GraduationCap, Sparkles, Trophy } from "lucide-react";
import type { AccessSummary, PlanCategory } from "@/types/subscription";
import { cn } from "@/utils/cn";

export const TRACK_LABEL: Record<PlanCategory, string> = { class: "Class tests", entrance: "Entrance tests" };

/** One-line explanation of the free-test rule for the current student. */
export function freeTestsNote(s: AccessSummary): string {
  if (!s.freeTrack) return `Choose class or entrance — your first test decides which track your ${s.freeTestLimit} free tests are for.`;
  const other = s.freeTrack === "class" ? "Entrance" : "Class";
  return `Your free tests are for ${TRACK_LABEL[s.freeTrack].toLowerCase()}. ${other} tests need a plan.`;
}

/** Free tests (one track, chosen by the first test) plus the student's active and pending plans. */
export function AccessStatus({ summary }: { summary: AccessSummary }) {
  const Icon = summary.freeTrack === "entrance" ? Trophy : summary.freeTrack === "class" ? GraduationCap : Sparkles;
  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-navy-900 text-accent-300">
            <Icon className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-navy-400">Free tests{summary.freeTrack ? ` · ${TRACK_LABEL[summary.freeTrack]}` : ""}</p>
            <p className="font-display text-xl font-bold text-navy-900">
              {summary.freeRemaining} <span className="text-sm font-medium text-navy-400">of {summary.freeTestLimit} left</span>
            </p>
          </div>
        </div>
        <div className="mt-4 flex gap-1" aria-hidden>
          {Array.from({ length: Math.min(summary.freeTestLimit, 10) }, (_, i) => (
            <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < summary.freeUsed ? "bg-accent-400" : "bg-navy-100")} />
          ))}
        </div>
        <p className="mt-3 text-sm text-navy-500">{freeTestsNote(summary)}</p>
      </div>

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
