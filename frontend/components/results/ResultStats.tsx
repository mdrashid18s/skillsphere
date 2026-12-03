"use client";

import { motion } from "framer-motion";
import { CheckCircle2, CircleDashed, Clock, Target, XCircle } from "lucide-react";
import type { TestResult } from "@/types/result";
import { formatDuration, formatOneDecimal } from "@/utils/format";

export function ResultStats({ result }: { result: TestResult }) {
  const pct = result.maxScore > 0 ? (Math.max(0, result.score) / result.maxScore) * 100 : 0;
  const items = [
    { label: "Correct", value: String(result.correct), icon: CheckCircle2, cls: "text-success-600 bg-success-50", sub: `+${result.correct * 4} marks` },
    { label: "Incorrect", value: String(result.incorrect), icon: XCircle, cls: "text-danger-600 bg-danger-50", sub: `−${result.incorrect} marks` },
    { label: "Unattempted", value: String(result.unattempted), icon: CircleDashed, cls: "text-navy-500 bg-navy-50", sub: "0 marks" },
    { label: "Percentage", value: `${formatOneDecimal(pct)}%`, icon: Target, cls: "text-primary-700 bg-primary-50", sub: `${result.score} of ${result.maxScore} marks` },
    { label: "Time taken", value: formatDuration(result.timeTakenSeconds), icon: Clock, cls: "text-royal-700 bg-accent-50", sub: `of ${result.durationSeconds / 60} min` },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((it, i) => (
        <motion.div key={it.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.06 }} className="rounded-2xl border border-navy-100 bg-white p-4 shadow-card">
          <span className={`grid h-9 w-9 place-items-center rounded-xl ${it.cls}`}>
            <it.icon className="h-4.5 w-4.5" />
          </span>
          <p className="mt-3 font-display text-2xl font-bold tabular-nums text-navy-900">{it.value}</p>
          <p className="text-sm font-medium text-navy-600">{it.label}</p>
          <p className="text-xs text-navy-400">{it.sub}</p>
        </motion.div>
      ))}
    </div>
  );
}
