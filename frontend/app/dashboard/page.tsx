"use client";

import { scoreBand } from "@/utils/scoreColor";
import { ScoreScale } from "@/components/charts/ScoreScale";
import { useSite } from "@/contexts/SiteContext";
import Link from "next/link";
import { ArrowRight, Award, CheckCircle2, Flame, PlayCircle, Trophy } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAsync } from "@/hooks/useAsync";
import { insightsService } from "@/services/insights.service";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState, Skeleton } from "@/components/common/Feedback";
import { ProgressBar } from "@/components/common/ProgressBar";
import { FirstTimeDashboard } from "@/components/dashboard/FirstTimeDashboard";
import { StatTile } from "@/components/dashboard/StatTile";
import { BadgeCelebration, BadgeProgress, PointsPopup, useMyBadge } from "@/components/badges/Badges";
import { RankArt, rankTier } from "@/components/performance/PerformanceSummary";
import { useOverallStanding } from "@/components/leaderboard/OverallRanking";
import { RecentResults } from "@/components/dashboard/RecentResults";
import { MasteryList } from "@/components/dashboard/MasteryList";
import { TestsOverview } from "@/components/test/TestsOverview";
import { AceSpotlightBanner, SHOW_ACE_BANNER } from "@/components/dashboard/AceSpotlightBanner";
import { Greeting } from "@/components/dashboard/Greeting";
import { SkillGauge } from "@/components/charts/SkillGauge";
import { StudentCoursesSection } from "@/components/dashboard/StudentCoursesSection";
import { SubjectPerformance } from "@/components/dashboard/SubjectPerformance";
import { SkillOverTime } from "@/components/dashboard/SkillOverTime";
import { usePrefs } from "@/contexts/PreferencesContext";
import { formatOneDecimal } from "@/utils/format";


function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <CardSkeleton key={i} lines={1} />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <CardSkeleton lines={6} className="lg:col-span-2" />
        <CardSkeleton lines={6} />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { href } = useSite();
  const { user, profile } = useAuth();
  const { t } = usePrefs();
  const { data, loading, error, reload } = useAsync(() => insightsService.dashboard(), []);
  // The same rank as the leaderboard: only after the Easy practice test of every subject.
  const standing = useOverallStanding();
  const rank = standing?.position ? { position: standing.position, of: standing.of } : null;
  // Points & badge (Classes 1–8): beside the name, a card under the greeting, and a celebration once.
  const myBadge = useMyBadge().data;

  if (loading) return <DashboardSkeleton />;
  if (error || !data) {
    const isUnverified = error?.message?.toLowerCase().includes("verify your email");
    if (isUnverified) {
      return (
        <div className="rounded-3xl border border-amber-200 bg-amber-50/50 p-8 text-center max-w-xl mx-auto my-12 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 border border-amber-200 text-amber-800 grid place-items-center mx-auto mb-4">
            <CheckCircle2 className="w-6 h-6 text-amber-700" />
          </div>
          <h2 className="text-xl font-bold text-navy-900 font-display">Email Verification Required</h2>
          <p className="mt-2 text-sm text-navy-600 leading-relaxed">
            Your account ({user?.email || "student"}) is almost ready. Please verify your email to access tests, papers and reports.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <ButtonLink href={`/?auth=verify&email=${encodeURIComponent(user?.email || "")}`} variant="accent" className="font-bold">
              Verify Email Now
            </ButtonLink>
            <button
              type="button"
              onClick={reload}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-navy-600 border border-navy-200 bg-white hover:bg-navy-50 cursor-pointer"
            >
              I already verified · Refresh
            </button>
          </div>
        </div>
      );
    }
    return <ErrorState message={error?.message ?? "Couldn’t load your dashboard."} onRetry={reload} />;
  }
  if (data.isFirstTime) return <FirstTimeDashboard name={user?.name ?? "there"} />;

  const goalPct = Math.min(100, (data.weeklyGoal.completed / data.weeklyGoal.target) * 100);
  const activeCourseName = data.course?.name ?? (profile?.currentClass ? `Class ${profile.currentClass}` : profile?.targetExam ?? null);

  return (
    <div className="space-y-6">
      <BadgeCelebration data={myBadge} />
      {/* New points: a 2-second popup. */}
      <PointsPopup />
      <Greeting
        name={user?.name ?? ""}
        badge={myBadge && <BadgeProgress data={myBadge} />}
        courseName={activeCourseName}
        subtitle={activeCourseName ? `Here’s your learning overview for ${activeCourseName}. Pick up where you left off or try something new.` : t("greet.subtitle")}
        aside={
          <SkillGauge
            compact
            label="Overall"
            value={data.overallPercent ?? 0}
            max={100}
            suffix="%"
            decimals={1}
            delta={data.testsCompleted > 1 ? (data.overallPercentDelta ?? 0) : null}
            href={href("/dashboard/performance")}
          />
        }
        action={
          <>
            <ButtonLink href={href("/test/start")} leftIcon={<PlayCircle />}>
              {t("greet.startNew")}
            </ButtonLink>
            <ButtonLink href={href("/dashboard/performance")} variant="outline" rightIcon={<ArrowRight className="hidden sm:block" />}>
              {t("greet.viewPerformance")}
            </ButtonLink>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {/* Overall percentage: the average of every test's marks, as a % of the maximum. */}
        <StatTile
          index={0}
          label="Overall percentage"
          value={data.overallPercent ?? 0}
          format={(v) => `${formatOneDecimal(v)}%`}
          icon={<Award />}
          tone="indigo"
          hint="The average of your marks in every test, as a percentage of the maximum marks."
          href={href("/dashboard/performance")}
          delta={data.testsCompleted > 1 ? { value: data.overallPercentDelta ?? 0, label: "points since last test" } : null}
          footer={
            <div>
              {/* Label row above the bar, like "This week" on the next card. */}
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[12px]">
                <span className="text-navy-500">{scoreBand(data.overallPercent ?? 0, 100)}</span>
                <span className="font-semibold tabular-nums text-navy-800">
                  {formatOneDecimal(data.overallPercent ?? 0)}%<span className="font-normal text-navy-400"> / 100%</span>
                </span>
              </div>
              <ScoreScale value={data.overallPercent ?? 0} max={100} showBand={false} className="mt-1.5" />
            </div>
          }
        />
        {/* Rank: the leaderboard rank (in the badge group), once every subject's Easy practice test is done. */}
        <StatTile
          index={1}
          label="Rank"
          value={rank?.position ?? 0}
          format={(v) => (rank ? `#${Math.round(v)}` : "—")}
          icon={<Trophy />}
          tone="info"
          hint="Your leaderboard rank. It appears after you finish the Easy practice test of every subject."
          href="/leaderboard"
          aside={rank && <RankArt position={rank.position} className="h-14 w-14" />}
          footer={
            rank ? (
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[12px]">
                  <span className="text-navy-500">{`Among ${rank.of} ${rank.of === 1 ? "student" : "students"}`}</span>
                  <span className="truncate font-semibold text-navy-800">{rankTier(rank.position)?.name ?? `Top ${Math.max(1, Math.round((rank.position / rank.of) * 100))}%`}</span>
                </div>
                <ProgressBar value={((rank.of - rank.position + 1) / rank.of) * 100} tone="info" className="mt-1.5" label="Rank" />
              </div>
            ) : standing && standing.required > 0 ? (
              <div>
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[12px]">
                  <span className="text-navy-500">Subjects done</span>
                  <span className="font-semibold tabular-nums text-navy-800">
                    {standing.completed}
                    <span className="font-normal text-navy-400"> / {standing.required}</span>
                  </span>
                </div>
                <ProgressBar value={(standing.completed / standing.required) * 100} tone="info" className="mt-1.5" label="Subjects done for rank" />
              </div>
            ) : (
              <p className="text-[12px] text-navy-500">Finish a practice test in every subject</p>
            )
          }
        />
        <StatTile
          index={2}
          label="Tests completed"
          value={data.testsCompleted}
          icon={<CheckCircle2 />}
          tone="success"
          href={href("/dashboard/tests")}
          footer={
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[12px]">
                <span className="text-navy-500">This week</span>
                <span className="font-semibold tabular-nums text-navy-800">
                  {data.weeklyGoal.completed}
                  <span className="font-normal text-navy-400"> / {data.weeklyGoal.target}</span>
                </span>
              </div>
              <ProgressBar value={goalPct} tone="success" className="mt-1.5" label="Weekly goal progress" />
            </div>
          }
        />
        <StatTile
          index={3}
          label="Current streak"
          value={data.streakDays}
          format={(v) => `${Math.round(v)} ${Math.round(v) === 1 ? "day" : "days"}`}
          icon={<Flame />}
          tone="orange"
          href={href("/streak")}
          footer={
            <p className="flex items-center gap-1.5 text-[12px] text-navy-500">
              <span className={data.streakDays ? "h-1.5 w-1.5 rounded-full bg-success-500" : "h-1.5 w-1.5 rounded-full bg-navy-300"} aria-hidden />
              {data.streakDays ? "Test within 30 hours to keep it" : "Take a test today to start one"}
            </p>
          }
        />
      </div>

      {/* The percentage in each test (same graph as Performance → Overview). */}
      <SkillOverTime
        history={data.skillHistory}
        detailsHref={href("/dashboard/performance")}
        courseName={activeCourseName}
      />

      {/* Free & Paid Centralized Tests ("Your tests"), below the graph. */}
      <TestsOverview />

      {/* Topic mastery: top 4 topics of the course, with "View all" opening the full page. */}
      {data.topicMastery.length > 0 && (
        <Card>
          <CardHeader
            title="Topic mastery"
            subtitle="Weighted by question difficulty"
            action={
              <Link href={href("/dashboard/topic-mastery")} className="inline-flex items-center gap-1 text-[13px] font-medium text-royal-700 transition-colors hover:text-royal-900">
                View all <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <CardBody>
            <MasteryList topics={data.topicMastery.slice(0, 4)} />
          </CardBody>
        </Card>
      )}

      {/* The same subject cards as the Performance page. */}
      <SubjectPerformance />

      <Card>
        <CardHeader
          title={activeCourseName ? `Recent test result · ${activeCourseName}` : "Recent test result"}
          action={<Link href={href("/dashboard/tests")} className="text-[13px] font-medium text-royal-700 transition-colors hover:text-royal-900">View all</Link>}
        />
        <CardBody className="pt-2">
          {/* Only the latest test here; "View all" opens the full list. */}
          <RecentResults items={data.recentResults.slice(0, 1)} />
        </CardBody>
      </Card>

      {/* The enrolled course, at the very bottom. */}
      <StudentCoursesSection />

      {/* Large dark spotlight banner at the very bottom of the dashboard */}
      {SHOW_ACE_BANNER && <AceSpotlightBanner courseName={activeCourseName} />}

    </div>
  );
}
