"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, FileText, Info, PlayCircle, Target } from "lucide-react";
import { DetailedReport } from "@/components/performance/DetailedReport";
import { PerformanceSummary } from "@/components/performance/PerformanceSummary";

type View = "overview" | "detailed";
import { useSite } from "@/contexts/SiteContext";
import { useAsync } from "@/hooks/useAsync";
import { insightsService, type Progress } from "@/services/insights.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { SubjectPerformance, pct, practiseHref } from "@/components/dashboard/SubjectPerformance";
import { Card } from "@/components/common/Card";
import { SkillOverTime } from "@/components/dashboard/SkillOverTime";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";

const shortDate = (iso: string | null) => (iso ? formatDate(iso, { day: "numeric", month: "short" }) : "");

/** /dashboard/performance — overall, rank, focus area, subjects and every test against the class average. */
export default function PerformancePage() {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => insightsService.progress(), []);
  // Overview (all tests) or the detailed report of one test. ?view=detailed opens that tab (old ?view=skill
  // links land on the overview), and switching tabs keeps the address in step.
  const [view, setViewState] = useState<View>("overview");
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    if (v === "detailed") setViewState(v);
  }, []);
  const setView = (v: View) => {
    setViewState(v);
    const url = new URL(window.location.href);
    if (v === "overview") url.searchParams.delete("view");
    else url.searchParams.set("view", v);
    window.history.replaceState(null, "", url);
  };
  const hasTests = !!data?.tests.length;

  return (
    <>
      <PageHeader
        title="Performance"
        description={
          view === "detailed"
            ? "One test, question by question, against the other students."
            : data?.course?.name
              ? `Your progress in ${data.course.name}, test by test, against the class average.`
              : "Your progress test by test, against the class average."
        }
        action={hasTests && <ViewToggle view={view} onChange={setView} />}
      />
      {/* The profile's course has no tests yet: say which course this page shows instead. */}
      {hasTests && data?.course?.profileCourse && (
        <div className="mb-5 flex items-start gap-3 rounded-2xl border border-royal-100 bg-royal-50/70 px-4 py-3 text-sm text-navy-700">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-royal-600" />
          <p>
            Your profile is set to <b className="text-navy-900">{data.course.profileCourse}</b>, which has no tests yet, so this shows your{" "}
            <b className="text-navy-900">{data.course.name}</b> tests. Take a {data.course.profileCourse} test and it will show here.{" "}
            <Link href={href("/test/start")} className="font-semibold text-royal-700 hover:underline">
              Start a test →
            </Link>
          </p>
        </div>
      )}
      {loading ? (
        <div className="space-y-6">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={6} />
        </div>
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn’t load your progress."} onRetry={reload} />
      ) : !data.tests.length ? (
        <Card>
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="Your progress will show here"
            description="Complete a test to see your scores, subjects and how you compare with the class."
            action={
              <ButtonLink href={href("/test/start")} variant="accent">
                Start a test
              </ButtonLink>
            }
          />
        </Card>
      ) : view === "detailed" ? (
        <DetailedReport tests={data.tests} />
      ) : (
        <div className="space-y-6">
          <PerformanceSummary p={data} />
          <SkillOverTimeCard onDetails={() => setView("detailed")} />
          {data.focus && <FocusArea p={data} />}
          <SubjectPerformance progress={data} />
        </div>
      )}
    </>
  );
}

/** Overview ↔ Detailed report switch in the page header. */
function ViewToggle({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const tabs = [
    { k: "overview" as const, label: "Overview", icon: BarChart3 },
    { k: "detailed" as const, label: "Detailed report", icon: FileText },
  ];
  return (
    <div role="tablist" aria-label="Performance view" className="inline-flex max-w-full overflow-x-auto rounded-xl bg-navy-100/70 p-1">
      {tabs.map((t) => (
        <button
          key={t.k}
          role="tab"
          aria-selected={view === t.k}
          onClick={() => onChange(t.k)}
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-[13.5px] font-semibold transition-colors sm:px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
            view === t.k ? "bg-accent-400 text-white shadow-[0_1px_2px_rgba(16,24,40,0.14),inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-navy-500 hover:bg-white/70 hover:text-navy-900",
          )}
        >
          <t.icon className={cn("h-4 w-4", view === t.k ? "text-white" : "text-navy-400")} />
          {t.label}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ overall percentage over time */

/** The overall percentage after each test, with the class average (the same graph as the dashboard). "Details" opens the detailed report. */
function SkillOverTimeCard({ onDetails }: { onDetails: () => void }) {
  const { data } = useAsync(() => insightsService.dashboard(), []);
  if (!data) return null;
  return <SkillOverTime history={data.skillHistory} onDetails={onDetails} />;
}

/* ------------------------------------------------------------------ focus area */

function FocusArea({ p }: { p: Progress }) {
  const f = p.focus!;
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-accent-200 bg-accent-50/60 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl icon-chip">
          <Target className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-royal-700">Focus area</p>
          <p className="mt-0.5 font-display text-lg font-bold text-navy-900">{f.subject} needs a check</p>
          <p className="mt-1 text-sm text-navy-600">
            Your average in {f.subject} is {pct(f.score)}
            {f.testTitle && f.testScore !== null ? ` (lowest: ${pct(f.testScore)} on ${f.testTitle}${f.testDate ? `, ${shortDate(f.testDate)}` : ""})` : ""}. A few more tests here will lift your overall score.
          </p>
        </div>
      </div>
      <ButtonLink href={practiseHref(p, f.subjectId)} variant="accent" className="shrink-0 font-bold" leftIcon={<PlayCircle className="h-4 w-4" />}>
        Practise {f.subject}
      </ButtonLink>
    </div>
  );
}

