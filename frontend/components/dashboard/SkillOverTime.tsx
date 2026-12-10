"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { TrendingDown, X } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { LineChart } from "@/components/charts/LineChart";
import { useSite } from "@/contexts/SiteContext";
import { useAsync } from "@/hooks/useAsync";
import { insightsService, type ProgressSubject } from "@/services/insights.service";
import { formatDate, formatOneDecimal } from "@/utils/format";
import type { SkillHistoryPoint } from "@/types/skill";

/** A test's own marks % (older responses only carry the running overall). */
const testPct = (h: SkillHistoryPoint) => Number(h.testPercent ?? h.score ?? 0);

/** A flash alert above the graph whenever the student's graph drops, listing low-scoring subjects below it. */
function DropFlash({ history, subjects }: { history: SkillHistoryPoint[]; subjects?: ProgressSubject[] }) {
  const { href } = useSite();
  const [closed, setClosed] = useState(false);

  const scores = history.map(testPct).map((v) => (Number.isFinite(v) ? v : 0));
  const prev = scores.length >= 2 ? scores[scores.length - 2] : 0;
  const last = scores.length >= 2 ? scores[scores.length - 1] : 0;
  const prevMax = scores.length >= 2 ? Math.max(...scores.slice(0, -1)) : 0;

  let text = "";
  if (history.length >= 2) {
    if (prev > last) {
      text = `Your latest score (${formatOneDecimal(last)}%) dropped ${formatOneDecimal(prev - last)} points from your previous test (${formatOneDecimal(prev)}%).`;
    } else if (last <= prev && prevMax > last) {
      text = `Your latest score (${formatOneDecimal(last)}%) is ${formatOneDecimal(prevMax - last)} points below your best test (${formatOneDecimal(prevMax)}%).`;
    }
  }

  const loaded = useAsync(
    () => (!text || subjects !== undefined ? Promise.resolve(null) : insightsService.progress()),
    [Boolean(text), subjects !== undefined],
  );
  const allSubjects = subjects ?? loaded.data?.subjects ?? [];
  const attentionSubjects = allSubjects.filter((s) => s.band === "attention").sort((a, b) => a.score - b.score);
  const lowSubjects = attentionSubjects.length
    ? attentionSubjects
    : allSubjects.filter((s) => s.band === "progressing").sort((a, b) => a.score - b.score);

  if (!text) return null;

  return (
    <AnimatePresence>
      {!closed && (
        <motion.div
          role="status"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ type: "spring", stiffness: 420, damping: 30 }}
          className="mb-4 flex items-start gap-3 rounded-xl border border-danger-200 bg-danger-50 px-3.5 py-2.5"
        >
          <motion.span
            className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-danger-100 text-danger-700"
            animate={{ scale: [1, 1.12, 1] }}
            transition={{ duration: 1.2, repeat: 2, ease: "easeInOut" }}
          >
            <TrendingDown className="h-4 w-4" />
          </motion.span>
          <div className="min-w-0 flex-1 text-sm text-navy-700">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="inline-flex items-center rounded-md bg-danger-100 px-2 py-0.5 text-xs font-bold text-danger-700">
                Needs attention
              </span>
              <span>{text}</span>
            </div>
            {lowSubjects.length > 0 && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-danger-800">
                <span className="font-medium text-danger-700">Low marks in:</span>
                {/* Low in every subject: one "All subjects" chip instead of listing each. */}
                {lowSubjects.length > 1 && lowSubjects.length === allSubjects.length ? (
                  <Link
                    href={href("/dashboard/performance")}
                    className="inline-flex items-center rounded-md border border-danger-200 bg-white/90 px-2 py-0.5 font-semibold text-danger-700 transition hover:border-danger-400 hover:bg-white"
                  >
                    All subjects
                  </Link>
                ) : lowSubjects.map((s) => (
                  <Link
                    key={s.id}
                    href={href(`/dashboard/performance/subjects/${s.id}`)}
                    className="inline-flex items-center gap-1 rounded-md border border-danger-200 bg-white/90 px-2 py-0.5 font-semibold text-danger-700 transition hover:border-danger-400 hover:bg-white"
                  >
                    <span>{s.name}</span>
                    <span className="tabular-nums text-[11px] opacity-80">({formatOneDecimal(s.score)}%)</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          <button type="button" onClick={() => setClosed(true)} className="shrink-0 rounded-lg p-1 text-navy-400 hover:bg-danger-100 hover:text-navy-700" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * "Percentage in each test" (Dashboard and Performance → Overview): one point per test with the
 * percentage scored in that test only. No averages (neither the running overall nor the class average).
 */
export function SkillOverTime({
  history,
  detailsHref,
  onDetails,
  courseName,
  subjects,
}: {
  history: SkillHistoryPoint[];
  /** "Details" as a link (Dashboard) … */
  detailsHref?: string;
  /** … or as a button (switches the Performance tab). */
  onDetails?: () => void;
  /** Active course or class name (e.g. "Class 2"). */
  courseName?: string | null;
  /** Optional subject breakdown for linking low-scoring subjects in the Needs attention alert. */
  subjects?: ProgressSubject[];
}) {
  const scores = history.map(testPct).map((v) => (Number.isFinite(v) ? v : 0));
  const last = scores[scores.length - 1] ?? 0;
  const best = scores.length ? Math.max(...scores) : 0;
  const details = detailsHref ? (
    <Link href={detailsHref} className="text-sm font-semibold text-primary-700 hover:underline">
      Details
    </Link>
  ) : onDetails ? (
    <button onClick={onDetails} className="text-sm font-semibold text-primary-700 hover:underline">
      Details
    </button>
  ) : null;

  const prefix = courseName ? `${courseName} · ` : "";

  return (
    <Card className="no-hover">
      <CardHeader
        title="Percentage in each test"
        subtitle={
          history.length <= 1
            ? `${prefix}Test 1 · ${formatOneDecimal(last)}%`
            : `${prefix}${history.length} tests · last test ${formatOneDecimal(last)}% · best ${formatOneDecimal(best)}%`
        }
        action={details}
      />
      <CardBody>
        <DropFlash history={history} subjects={subjects} />
        {history.length > 0 ? (
          <LineChart
            ariaLabel="Percentage scored in each test"
            yMin={0}
            yMax={100}
            format={(v) => `${formatOneDecimal(v)}%`}
            data={history.map((h, i) => {
              const change = i > 0 ? scores[i] - scores[i - 1] : 0;
              return {
                label: `Test ${h.testNumber ?? i + 1}`,
                value: scores[i],
                detail: `${formatDate(h.date)}${i > 0 && change !== 0 ? ` · ${change > 0 ? "+" : ""}${formatOneDecimal(change)}% vs previous test` : ""}`,
              };
            })}
          />
        ) : (
          <p className="py-12 text-center text-sm text-navy-500">Take your first test to see your performance graph.</p>
        )}
      </CardBody>
    </Card>
  );
}
