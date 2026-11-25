"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Database, Gauge, Layers, Scale } from "lucide-react";
import { cn } from "@/utils/cn";
import { SectionHeading } from "./SectionHeading";

const SCENARIOS = {
  struggling: { label: "Struggling", rate: "38%", mix: { easy: 45, medium: 45, hard: 10 }, note: "More conceptual questions, then difficulty rebuilds gradually." },
  steady: { label: "On track", rate: "62%", mix: { easy: 30, medium: 50, hard: 20 }, note: "Balanced mix — the engine holds steady." },
  excelling: { label: "Excelling", rate: "83%", mix: { easy: 10, medium: 30, hard: 60 }, note: "Harder questions are introduced step by step." },
} as const;

type Key = keyof typeof SCENARIOS;

const POINTS = [
  { icon: Layers, title: "Per-scope statistics", body: "Separate stats for every Class/Exam + Subject + Topic + Subtopic." },
  { icon: Scale, title: "No knee-jerk changes", body: "Difficulty only moves after a configurable minimum sample of answers and students." },
  { icon: Gauge, title: "Gradual steps", body: "Each recalculation shifts the mix by a capped step, never all at once." },
  { icon: Database, title: "IRT-ready", body: "Pluggable strategy layer so Item Response Theory models can replace thresholds later." },
];

export function AdaptiveTech() {
  const [k, setK] = useState<Key>("steady");
  const s = SCENARIOS[k];
  const bars = [
    { key: "easy", label: "Easy", color: "bg-success-500", v: s.mix.easy },
    { key: "medium", label: "Medium", color: "bg-warning-500", v: s.mix.medium },
    { key: "hard", label: "Hard", color: "bg-danger-500", v: s.mix.hard },
  ];

  return (
    <section className="py-20 sm:py-24">
      <div className="container grid items-center gap-14 lg:grid-cols-2">
        <div>
          <SectionHeading align="left" eyebrow="Adaptive testing technology" title="Difficulty that follows the evidence" description="The engine looks at how students actually perform on each subtopic — correct-answer rates, question difficulty, attempts and mastery — and tunes the next paper accordingly." />
          <ul className="mt-8 grid gap-5 sm:grid-cols-2">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-3">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy-900 text-accent-300">
                  <p.icon className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="font-semibold text-navy-900">{p.title}</p>
                  <p className="mt-0.5 text-sm text-navy-500">{p.body}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div data-card className="rounded-3xl border border-navy-100 bg-white p-6 shadow-soft sm:p-8">
          <p className="text-sm font-semibold text-navy-900">Try it: how does the next paper change?</p>
          <div role="tablist" aria-label="Performance scenario" className="mt-4 inline-flex rounded-xl bg-navy-50 p-1">
            {(Object.keys(SCENARIOS) as Key[]).map((key) => (
              <button
                key={key}
                role="tab"
                aria-selected={k === key}
                onClick={() => setK(key)}
                className={cn("relative rounded-lg px-3.5 py-1.5 text-sm font-medium transition", k === key ? "text-navy-900" : "text-navy-500 hover:text-navy-800")}
              >
                {k === key && <motion.span layoutId="scenario-pill" className="absolute inset-0 rounded-lg bg-white shadow-card" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                <span className="relative">{SCENARIOS[key].label}</span>
              </button>
            ))}
          </div>

          <div className="mt-6 flex items-baseline gap-2">
            <span className="font-display text-3xl font-bold tabular-nums text-navy-900">{s.rate}</span>
            <span className="text-sm text-navy-500">average correct rate in this subtopic</span>
          </div>

          <div className="mt-6 space-y-4">
            {bars.map((b) => (
              <div key={b.key}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="font-medium text-navy-700">{b.label}</span>
                  <span className="font-semibold tabular-nums text-navy-900">{b.v}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-navy-100">
                  <motion.div className={cn("h-full rounded-full", b.color)} animate={{ width: `${b.v}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-6 rounded-xl bg-navy-50 px-4 py-3 text-sm text-navy-600">{s.note}</p>
          <p className="mt-3 text-xs text-navy-400">Illustrative. Changes apply only once a scope has enough data (e.g. ≥200 answers from ≥20 students).</p>
        </div>
      </div>
    </section>
  );
}
