"use client";

import { motion } from "framer-motion";
import { AlertTriangle, BookOpen, CheckCircle2, Clock, Layers, ListChecks, MinusCircle, PlusCircle, Save } from "lucide-react";
import type { SelectionLabels } from "@/types/catalog";
import type { TestSummaryConfig } from "@/types/test";

export function TestSummary({ labels, config }: { labels: SelectionLabels; config: TestSummaryConfig }) {
  const rows = [
    { k: "Category", v: labels.category },
    labels.class ? { k: "Class", v: `${labels.class}${labels.board ? ` · ${labels.board}` : ""}` } : { k: "Exam", v: labels.exam },
    { k: "Subject", v: labels.subject },
    ...(labels.mode && !labels.subtopic ? [{ k: "Test type", v: labels.mode }] : [{ k: "Topic", v: labels.topic }, { k: "Subtopic", v: labels.subtopic }]),
  ];
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <div className="rounded-2xl border border-navy-100 bg-white p-6">
        <h3 className="flex items-center gap-2 font-display font-semibold text-navy-900">
          <Layers className="h-4 w-4 text-primary-700" /> Your test
        </h3>
        <dl className="mt-4 divide-y divide-navy-100">
          {rows.map((r) => (
            <div key={r.k} className="flex items-center justify-between gap-4 py-3 text-sm">
              <dt className="text-navy-500">{r.k}</dt>
              <dd className="text-right font-semibold text-navy-900">{r.v ?? "—"}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-primary-50 p-4">
            <ListChecks className="h-5 w-5 text-primary-700" />
            <p className="mt-2 font-display text-2xl font-bold text-navy-900">{config.totalQuestions}</p>
            <p className="text-xs text-navy-500">Total questions</p>
          </div>
          <div className="rounded-xl bg-accent-50 p-4">
            <Clock className="h-5 w-5 text-accent-700" />
            <p className="mt-2 font-display text-2xl font-bold text-navy-900">{config.durationMinutes} min</p>
            <p className="text-xs text-navy-500">Duration</p>
          </div>
        </div>
      </div>
      <div className="rounded-2xl border border-navy-100 bg-white p-6">
        <h3 className="flex items-center gap-2 font-display font-semibold text-navy-900">
          <BookOpen className="h-4 w-4 text-primary-700" /> Before you begin
        </h3>
        <ul className="mt-4 space-y-3 text-sm text-navy-600">
          <li className="flex gap-2.5">
            <PlusCircle className="mt-0.5 h-4 w-4 shrink-0 text-success-600" /> +{config.marksPerQuestion} for each correct answer
          </li>
          {config.negativeMarks > 0 ? (
            <li className="flex gap-2.5">
              <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger-600" /> −{config.negativeMarks} for each incorrect answer; unattempted questions score 0
            </li>
          ) : (
            <li className="flex gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-600" /> No negative marking; unattempted questions score 0
            </li>
          )}
          <li className="flex gap-2.5">
            <Save className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" /> Answers save automatically — you can refresh without losing progress
          </li>
          <li className="flex gap-2.5">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" /> The timer runs on our server and continues even if you close the tab
          </li>
          <li className="flex gap-2.5">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary-600" /> The test submits automatically when time runs out
          </li>
        </ul>
        <p className="mt-5 flex gap-2 rounded-xl bg-warning-50 px-3.5 py-3 text-xs text-warning-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />{" "}
          {labels.subtopic
            ? "If there aren’t enough questions in this subtopic, related subtopics from the same topic are included."
            : "Questions come from every topic of the subject, like the real exam. Plan your time across the whole paper."}
        </p>
      </div>
    </motion.div>
  );
}
