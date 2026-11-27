"use client";

import { scoreColor } from "@/utils/scoreColor";
import { motion } from "framer-motion";
import { AlertTriangle, Clock3, Sparkles } from "lucide-react";
import type { TestResult } from "@/types/result";
import { ScoreRing } from "@/components/charts/ScoreRing";
import { Badge } from "@/components/common/Badge";
import { formatDate } from "@/utils/format";

function headline(acc: number): { title: string; body: string } {
  if (acc >= 85) return { title: "Outstanding work!", body: "You’re well ahead on this subtopic — expect a tougher mix next time." };
  if (acc >= 70) return { title: "Strong performance", body: "Solid command of the material. A few gaps left to close." };
  if (acc >= 50) return { title: "Good effort — you’re building up", body: "You’re getting there. Focus on the areas below to level up." };
  return { title: "A useful baseline", body: "Every expert started here. Review the explanations and try again." };
}

export function ResultHero({ result }: { result: TestResult }) {
  const h = headline(result.accuracy);
  return (
    <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-3xl border border-navy-100 bg-white p-6 shadow-card sm:p-8">
      <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-violet-100/70 blur-3xl" aria-hidden />
      <div className="absolute -bottom-24 left-10 h-60 w-60 rounded-full bg-accent-100/60 blur-3xl" aria-hidden />
      <div className="relative flex flex-col items-center gap-8 md:flex-row md:items-center">
        <div className="relative">
          <ScoreRing value={Math.max(0, result.score)} max={result.maxScore} size={188} stroke={14} scoreColored label={`of ${result.maxScore} marks`} />
          {result.accuracy >= 70 &&
            [0, 1, 2, 3, 4, 5].map((i) => (
              <motion.span
                key={i}
                className="absolute left-1/2 top-1/2 h-2 w-2 rounded-full"
                style={{ backgroundColor: ["#252e40", "#C9A24D", "#C9A24D"][i % 3] }}
                initial={{ x: 0, y: 0, opacity: 0 }}
                animate={{ x: Math.cos((i / 6) * Math.PI * 2) * 120, y: Math.sin((i / 6) * Math.PI * 2) * 120, opacity: [0, 1, 0] }}
                transition={{ duration: 1.4, delay: 1.2 }}
                aria-hidden
              />
            ))}
        </div>
        <div className="text-center md:text-left">
          <div className="flex flex-wrap justify-center gap-2 md:justify-start">
            <Badge tone="primary">{result.labels.category}</Badge>
            {result.submitReason === "left_window" ? (
              <Badge tone="danger" icon={<AlertTriangle className="h-3 w-3" />}>
                Auto-submitted: left the test screen
              </Badge>
            ) : (
              result.status === "auto_submitted" && (
                <Badge tone="warning" icon={<Clock3 className="h-3 w-3" />}>
                  Auto-submitted at time limit
                </Badge>
              )
            )}
          </div>
          <h1 className="mt-3 text-2xl font-bold text-navy-900 sm:text-[28px]">{h.title}</h1>
          <p className="mt-1.5 max-w-lg text-navy-500">{h.body}</p>
          <p className="mt-4 text-sm text-navy-600">
            <span className="font-semibold text-navy-900">{result.title}</span>
            <span className="text-navy-400"> · {formatDate(result.submittedAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span>
          </p>
          <div className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-primary-50 to-violet-50 px-4 py-2.5 ring-1 ring-primary-100">
            <Sparkles className="h-4 w-4 text-violet-600" />
            <span className="text-sm text-navy-700">
              Skill score <span className="font-display font-bold" style={{ color: scoreColor(result.skillScore) }}>{result.skillScore}</span>
              {result.skillScoreDelta !== null && result.skillScoreDelta !== 0 && (
                <span className={result.skillScoreDelta > 0 ? "ml-1 font-semibold text-success-700" : "ml-1 font-semibold text-danger-600"}>
                  ({result.skillScoreDelta > 0 ? "+" : ""}
                  {result.skillScoreDelta})
                </span>
              )}
              {result.skillScoreDelta === null && <span className="ml-1 text-navy-500">— your baseline</span>}
            </span>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
