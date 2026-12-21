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

/** Short subject names for the one-line alert ("Social Science" → "SST", "English" → "Eng"); full name on hover. */
const SHORT: Record<string, string> = {
  english: "Eng", mathematics: "Maths", math: "Maths", science: "Sci", "social science": "SST", "social studies": "SST",
  physics: "Phy", chemistry: "Chem", biology: "Bio", "computer science": "CS", "environmental studies": "EVS",
  "general knowledge": "GK", geography: "Geo", history: "Hist", economics: "Eco", reasoning: "Reason",
};
function shortSubject(name: string): string {
  // A name that carries its own short form, e.g. "Social Studies & EVS (SST)" → "SST".
  const own = name.match(/\(([^()]{1,8})\)\s*$/);
  if (own) return own[1].trim();
  const key = name.trim().toLowerCase();
  if (SHORT[key]) return SHORT[key];
  if (name.length <= 7) return name;
  const words = name.trim().split(/\s+/).filter((w) => /^\p{L}/u.test(w));
  return words.length > 1 ? words.map((w) => w[0]!.toUpperCase()).join("") : name.slice(0, 4);
}

/** A flash alert above the graph whenever the student's graph drops, listing low-scoring subjects below it. */
function DropFlash({ history, subjects }: { history: SkillHistoryPoint[]; subjects?: ProgressSubject[] }) {
  const { href } = useSite();
  const [closed, setClosed] = useState(false);

  const scores = history.map(testPct).map((v) => (Number.isFinite(v) ? v : 0));
  const prev = scores.length >= 2 ? scores[scores.length - 2] : 0;
  const last = scores.length >= 2 ? scores[scores.length - 1] : 0;
  const prevMax = scores.length >= 2 ? Math.max(...scores.slice(0, -1)) : 0;

  // "Down 20 pts  20% → 0%", or "16 pts below best  80% → 64%".
  let text = "";
  let from = 0;
  if (history.length >= 2) {
    if (prev > last) {
      text = `Down ${formatOneDecimal(prev - last)} pts`;
      from = prev;
    } else if (last <= prev && prevMax > last) {
      text = `${formatOneDecimal(prevMax - last)} pts below best`;
      from = prevMax;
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
          className="mb-3 flex items-center gap-2 rounded-xl border border-danger-200 bg-danger-50 px-3 py-2"
        >
          {/* One line: the drop on the left, the weakest subjects on the right (wraps under it on phones). */}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px]">
            <span className="inline-flex min-w-0 items-center gap-2">
              <motion.span
                className="shrink-0 text-danger-600"
                animate={{ scale: [1, 1.18, 1] }}
                transition={{ duration: 1.2, repeat: 2, ease: "easeInOut" }}
              >
                <TrendingDown className="h-4 w-4" />
              </motion.span>
              <span className="whitespace-nowrap font-bold text-navy-900">{text}</span>
              <span className="whitespace-nowrap tabular-nums text-navy-500">
                {formatOneDecimal(from)}% → <span className="font-semibold text-danger-600">{formatOneDecimal(last)}%</span>
              </span>
            </span>
            {lowSubjects.length > 0 && (
              <span className="inline-flex min-w-0 items-center gap-1.5 text-navy-500 sm:ml-auto">
                <span>Low:</span>
                {/* Low in every subject: one "All subjects" link instead of listing each. */}
                {lowSubjects.length > 1 && lowSubjects.length === allSubjects.length ? (
                  <Link href={href("/dashboard/performance")} className="font-semibold text-danger-600 hover:underline">
                    All subjects
                  </Link>
                ) : (
                  lowSubjects.slice(0, 3).map((s, i) => (
                    <span key={s.id} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      {i > 0 && <span aria-hidden>·</span>}
                      <Link href={href(`/dashboard/performance/subjects/${s.id}`)} title={s.name} className="hover:underline">
                        <span className="text-navy-600">{shortSubject(s.name)}</span>{" "}
                        <span className="font-semibold tabular-nums text-danger-600">{formatOneDecimal(s.score)}%</span>
                      </Link>
                    </span>
                  ))
                )}
              </span>
            )}
          </div>
          <button type="button" onClick={() => setClosed(true)} className="shrink-0 rounded-md p-1 text-navy-400 hover:bg-danger-100 hover:text-navy-700" aria-label="Dismiss">
            <X className="h-3.5 w-3.5" />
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
            : `${prefix}${history.length} tests`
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
          <p className="py-8 text-center text-sm text-navy-500">Take your first test to see your performance graph.</p>
        )}
      </CardBody>
    </Card>
  );
}
