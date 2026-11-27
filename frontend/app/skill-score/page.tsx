"use client";

import { ScoreScale } from "@/components/charts/ScoreScale";
import { scoreColor, scoreTint } from "@/utils/scoreColor";
import { useSite } from "@/contexts/SiteContext";
import { useState } from "react";
import { Award, Gauge, Info, Repeat, Target, TrendingDown, TrendingUp, Zap } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { insightsService } from "@/services/insights.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { ScoreRing } from "@/components/charts/ScoreRing";
import { LineChart } from "@/components/charts/LineChart";
import { MasteryList } from "@/components/dashboard/MasteryList";
import { ProgressBar } from "@/components/common/ProgressBar";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";

const LEVEL = { beginner: "Beginner", developing: "Developing", proficient: "Proficient", advanced: "Advanced", expert: "Expert" } as const;

export default function SkillScorePage() {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => insightsService.skill(), []);
  const [subject, setSubject] = useState("all");

  if (loading)
    return (
      <div className="grid gap-6 lg:grid-cols-3">
        <CardSkeleton lines={5} />
        <CardSkeleton lines={5} className="lg:col-span-2" />
      </div>
    );
  if (error || !data) return <ErrorState message={error?.message ?? "Couldn’t load your skill score."} onRetry={reload} />;

  if (!data.history.length)
    return (
      <>
        <PageHeader title="Skill Score" />
        <Card>
          <EmptyState icon={<Award className="h-5 w-5" />} title="Your skill score appears after your first test" description="It combines accuracy, the difficulty of questions you get right, consistency and pace into one 0–1000 practice indicator." action={<ButtonLink href={href("/test/start")}>Take your first test</ButtonLink>} />
        </Card>
      </>
    );

  const components = [
    { key: "accuracy", label: "Accuracy", value: data.accuracy, weight: data.weights.accuracy, icon: Target, desc: "Correct answers out of those you attempted." },
    { key: "difficulty", label: "Difficulty-weighted", value: null, weight: data.weights.difficulty, icon: Gauge, desc: "Hard questions count 2.2×, medium 1.5×, easy 1×." },
    { key: "consistency", label: "Consistency", value: data.consistency, weight: data.weights.consistency, icon: Repeat, desc: "How steady your accuracy is across recent tests." },
    { key: "speed", label: "Pace", value: data.speed, weight: data.weights.speed, icon: Zap, desc: "Average time per question vs. a 72-second target." },
  ];

  const topics = subject === "all" ? data.topics : data.topics.filter((t) => t.subject === subject);
  const growthPct = data.growthPercentage ?? 0;

  return (
    <>
      <PageHeader title="Skill Score" description="A practice indicator that tracks how your understanding is growing." />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-6 text-center">
          <p className="text-sm font-medium text-navy-500">Overall skill score</p>
          <div className="mt-4 flex justify-center">
            <ScoreRing value={data.overall} max={1000} size={200} stroke={14} scoreColored label="out of 1000" />
          </div>
          <p className="mt-4 inline-flex rounded-full px-3 py-1 text-sm font-semibold" style={{ background: scoreTint(data.overall), color: scoreColor(data.overall) }}>{LEVEL[data.level]}</p>
          <div className="mx-auto mt-4 max-w-[220px] text-left">
            <ScoreScale value={data.overall} showBand={false} />
          </div>
          <div className="mt-6 grid grid-cols-3 gap-2 text-center">
            {[
              { l: "Accuracy", v: data.accuracy },
              { l: "Consistency", v: data.consistency },
              { l: "Pace", v: data.speed },
            ].map((x) => (
              <div key={x.l} className="rounded-xl bg-navy-50 p-2.5">
                <p className="font-display text-lg font-bold tabular-nums text-navy-900">{x.v}%</p>
                <p className="text-[11px] text-navy-500">{x.l}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Improvement over time"
            subtitle={
              data.history.length <= 1
                ? `Test 1 completed · Baseline score: ${data.overall} (Growth: 0%)`
                : `Comparing ${data.history.length} tests · ${growthPct > 0 ? `+${growthPct}%` : `${growthPct}%`} overall growth`
            }
          />
          <CardBody>
            <LineChart
              ariaLabel="Skill score after each test"
              data={data.history.map((h, i) => ({
                label: `Test ${h.testNumber ?? i + 1}`,
                value: h.score,
                detail: `${h.subject ? `${h.subject} · ` : ""}${formatDate(h.date)} (${h.score} pts${h.delta ? ` · ${h.delta > 0 ? `+${h.delta}` : h.delta}` : ""})`,
              }))}
            />
          </CardBody>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card>
          <CardHeader title="Subject-wise skill score" />
          <CardBody>
            <ul className="space-y-4">
              {data.subjects.map((s) => (
                <li key={s.subject}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="flex items-center gap-2 font-medium text-navy-800">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: scoreColor(s.score) }} aria-hidden />
                      {s.subject}
                    </span>
                    <span className="flex items-center gap-2 text-sm">
                      {s.trend !== 0 && (
                        <span className={cn("inline-flex items-center gap-0.5 text-xs font-semibold", s.trend > 0 ? "text-success-700" : "text-danger-600")}>
                          {s.trend > 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                          {s.trend > 0 ? "+" : ""}
                          {s.trend}
                        </span>
                      )}
                      <span className="font-display font-bold tabular-nums text-navy-900">{s.score}</span>
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-navy-100">
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${s.score / 10}%`, backgroundColor: scoreColor(s.score) }} />
                  </div>
                  <p className="mt-1 text-xs text-navy-500">
                    {s.testsTaken} {s.testsTaken === 1 ? "test" : "tests"} · {s.accuracy}% avg. accuracy
                  </p>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Topic-wise mastery"
            action={
              <select value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Filter by subject" className="h-9 rounded-lg border border-navy-200 bg-white px-2 text-sm focus:outline-none focus:ring-4 focus:ring-primary-100">
                <option value="all">All subjects</option>
                {data.subjects.map((s) => (
                  <option key={s.subject}>{s.subject}</option>
                ))}
              </select>
            }
          />
          <CardBody>
            <MasteryList topics={topics} />
          </CardBody>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="How your skill score is calculated" subtitle="Each test produces a test score; your overall score is a moving average (70% previous, 30% latest)." action={<Info className="h-5 w-5 text-navy-400" />} />
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {components.map((c) => (
              <div key={c.key} className="rounded-2xl border border-navy-100 p-4">
                <div className="flex items-center justify-between">
                  <c.icon className="h-5 w-5 text-primary-700" />
                  <span className="rounded-full bg-navy-50 px-2 py-0.5 text-xs font-semibold text-navy-600">{Math.round(c.weight * 100)}% weight</span>
                </div>
                <p className="mt-3 font-semibold text-navy-900">{c.label}</p>
                <p className="mt-1 text-xs text-navy-500">{c.desc}</p>
                {c.value !== null && <ProgressBar value={c.value} className="mt-3" label={c.label} />}
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs text-navy-400">The skill score is a practice indicator for your own progress. It is not an official academic grade, rank or prediction of exam results. Weights are configured by administrators.</p>
        </CardBody>
      </Card>
    </>
  );
}
