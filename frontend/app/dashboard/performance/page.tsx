"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, FileText, Info } from "lucide-react";
import { DetailedReport, type ReportFilter } from "@/components/performance/DetailedReport";
import { PerformanceSummary } from "@/components/performance/PerformanceSummary";
import { useOverallStanding } from "@/components/leaderboard/OverallRanking";

type View = "overview" | "detailed";
import { useSite } from "@/contexts/SiteContext";
import { useAsync } from "@/hooks/useAsync";
import { insightsService, type ProgressSubject } from "@/services/insights.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { SubjectPerformance } from "@/components/dashboard/SubjectPerformance";
import { Card } from "@/components/common/Card";
import { SkillOverTime } from "@/components/dashboard/SkillOverTime";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";

/** /dashboard/performance — overall, rank, subjects and every test against the class average. */
export default function PerformancePage() {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => insightsService.progress(), []);
  // The leaderboard rank (once every subject's Easy practice test is done), the same as the dashboard.
  const standing = useOverallStanding();
  const rank = standing?.position ? { position: standing.position, of: standing.of } : null;
  // Overview (all tests) or the detailed report of one test. ?view=detailed opens that tab (old ?view=skill
  // links land on the overview), and switching tabs keeps the address in step.
  const [view, setViewState] = useState<View>("overview");
  const [initialAttemptId, setInitialAttemptId] = useState<string | undefined>(undefined);
  const [initialFilter, setInitialFilter] = useState<ReportFilter | undefined>(undefined);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const v = sp.get("view");
    const aid = sp.get("attemptId") ?? undefined;
    const f = sp.get("filter");
    if (v === "detailed") setViewState(v);
    if (aid) setInitialAttemptId(aid);
    if (f === "correct" || f === "wrong" || f === "blank" || f === "all") setInitialFilter(f);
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
            ? "One test, question by question."
            : data?.course?.name
              ? `${data.course.name} progress`
              : "Your progress, test by test."
        }
        action={hasTests && <ViewToggle view={view} onChange={setView} />}
      />
      {/* The profile's course has no tests yet: say which course this page shows instead. */}
      {hasTests && data?.course?.profileCourse && (
        <div className="mb-4 flex items-start gap-3 rounded-2xl border border-royal-100 bg-royal-50/70 px-4 py-2.5 text-sm text-navy-700">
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
        <div className="space-y-4">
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
            description="Take a test first"
            action={
              <ButtonLink href={href("/test/start")} variant="accent">
                Start a test
              </ButtonLink>
            }
          />
        </Card>
      ) : view === "detailed" ? (
        <DetailedReport tests={data.tests} initialAttemptId={initialAttemptId} initialFilter={initialFilter} />
      ) : (
        <div className="space-y-4">
          <PerformanceSummary p={data} rank={rank} />
          <SkillOverTimeCard subjects={data.subjects} onDetails={() => setView("detailed")} />
          <SubjectPerformance progress={data} />
        </div>
      )}
    </>
  );
}

/** Overview ↔ Detailed report switch in the page header. */
function ViewToggle({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  const tabs = [
    { k: "overview" as const, label: "Overview", short: "Overview", icon: BarChart3 },
    { k: "detailed" as const, label: "Detailed report", short: "Report", icon: FileText },
  ];
  return (
    <div role="tablist" aria-label="Performance view" className="inline-flex max-w-full rounded-xl bg-navy-100/70 p-0.5 sm:p-1">
      {tabs.map((t) => (
        <button
          key={t.k}
          role="tab"
          aria-selected={view === t.k}
          onClick={() => onChange(t.k)}
          className={cn(
            "inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 text-[11.5px] font-semibold transition-colors sm:h-9 sm:gap-2 sm:px-3.5 sm:text-[13.5px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
            view === t.k ? "bg-accent-400 text-white shadow-[0_1px_2px_rgba(16,24,40,0.14),inset_0_1px_0_rgba(255,255,255,0.08)]" : "text-navy-500 hover:bg-white/70 hover:text-navy-900",
          )}
        >
          <t.icon className={cn("h-3 w-3 sm:h-4 sm:w-4", view === t.k ? "text-white" : "text-navy-400")} />
          <span className="sm:hidden">{t.short}</span>
          <span className="hidden sm:inline">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ overall percentage over time */

/** The overall percentage after each test (the same graph as the dashboard). "Details" opens the detailed report. */
function SkillOverTimeCard({ subjects, onDetails }: { subjects: ProgressSubject[]; onDetails: () => void }) {
  const { data } = useAsync(() => insightsService.dashboard(), []);
  if (!data) return null;
  return <SkillOverTime history={data.skillHistory} subjects={subjects} onDetails={onDetails} />;
}

