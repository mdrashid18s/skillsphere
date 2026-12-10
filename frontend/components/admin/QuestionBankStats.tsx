"use client";

import type { ReactNode } from "react";
import type { PlatformAnalytics } from "@/types/admin";
import type { Difficulty } from "@/types/test";
import { DonutChart, type DonutSlice } from "@/components/charts/DonutChart";
import { BarList } from "@/components/charts/BarList";
import { SERIES } from "@/components/charts/palette";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { InfoTip } from "@/components/common/InfoTip";
import { formatCompact } from "@/utils/format";

export const num = (v: number) => Math.round(v).toLocaleString("en-IN");

/** Easy / Medium / Hard with their colours. */
export const difficultySlices = (mix: Record<Difficulty, number>): DonutSlice[] => [
  { label: "Easy", value: mix.easy, color: "#059669" },
  { label: "Medium", value: mix.medium, color: "#d97706" },
  { label: "Hard", value: mix.hard, color: "#dc2626" },
];

/** The same subject can come from several courses: one line per name, biggest first. */
export function mergeSubjects(rows: { subject: string; count: number }[]) {
  return Object.values(
    rows.reduce<Record<string, { subject: string; count: number }>>((acc, s) => {
      const key = s.subject.trim().toLowerCase();
      acc[key] ??= { subject: s.subject.trim(), count: 0 };
      acc[key].count += s.count;
      return acc;
    }, {}),
  ).sort((x, y) => y.count - x.count);
}

const TotalCenter = ({ total }: { total: number }) => (
  <div>
    <div className="flex items-center justify-center gap-0.5 font-display text-xl font-bold tabular-nums text-navy-900">
      {formatCompact(total)}
      {formatCompact(total) !== num(total) && (
        <InfoTip label={`Total questions: ${num(total)}`} align="right" className="pointer-events-auto font-sans">
          {num(total)}
        </InfoTip>
      )}
    </div>
    <div className="text-[11px] font-medium text-navy-400">Questions</div>
  </div>
);

/** Dashboard overview: only the difficulty ring; the details are on the Question bank page. */
export function QuestionBankRingCard({ data, action }: { data: PlatformAnalytics; action?: ReactNode }) {
  return (
    <Card className="flex h-full flex-col">
      <CardHeader title="Question bank" subtitle="Questions by difficulty" action={action} />
      <CardBody className="flex flex-1 items-center justify-center">
        <DonutChart
          ariaLabel="Questions by difficulty"
          labels="ring"
          size={232}
          thickness={48}
          formatValue={num}
          center={<TotalCenter total={data.totals.questions} />}
          slices={difficultySlices(data.difficultyMix)}
        />
      </CardBody>
    </Card>
  );
}

/** Question bank page: the difficulty split (ring and list) beside the subjects with the most questions. */
export function QuestionBankBreakdown({ data }: { data: PlatformAnalytics }) {
  const subjects = mergeSubjects(data.questionBreakdown?.topSubjects ?? []);
  const top = subjects[0]?.count ?? 1;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2">
      <Card className="flex flex-col">
        <CardHeader title="By difficulty" subtitle="How the questions are split across Easy, Medium and Hard" />
        <CardBody className="flex flex-1 flex-col justify-center">
          <DonutChart ariaLabel="Questions by difficulty" size={180} thickness={30} formatValue={num} center={<TotalCenter total={data.totals.questions} />} slices={difficultySlices(data.difficultyMix)} />
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Top subjects in bank" subtitle="Subjects with the most questions" />
        <CardBody>
          {subjects.length ? (
            <BarList items={subjects.map((s, i) => ({ label: s.subject, value: s.count, max: top, color: SERIES[i % SERIES.length] }))} format={num} />
          ) : (
            <p className="rounded-xl bg-surface px-4 py-8 text-center text-sm text-navy-500">No questions yet.</p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
