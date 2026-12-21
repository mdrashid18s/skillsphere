"use client";

import Link from "next/link";
import { useState } from "react";
import { Activity, ArrowRight, ArrowUpRight, ClipboardCheck, Crown, FileQuestion, Upload, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission, adminLinksFor } from "@/components/admin/AdminShell";
import { usePrefs } from "@/contexts/PreferencesContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { StatTile } from "@/components/dashboard/StatTile";
import { BarList } from "@/components/charts/BarList";
import { CoursesCard } from "@/components/admin/CoursesCard";
import { AttentionCard, CourseResultsCard, RecentMessagesCard, TodayCard } from "@/components/admin/DashboardOverview";
import { RevenueAnalyticsPanel } from "@/components/admin/RevenueAnalyticsPanel";
import { QuestionBankRingCard } from "@/components/admin/QuestionBankStats";
import { ReviewDesk } from "@/components/admin/ReviewDesk";
import { SERIES } from "@/components/charts/palette";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { can } from "@/utils/rbac";
import { DEMO_MODE } from "@/utils/config";
import { cn } from "@/utils/cn";
import { formatCompact } from "@/utils/format";

const num = (v: number) => Math.round(v).toLocaleString("en-IN");

function QuickActions() {
  const { href } = useSite();
  const { user } = useAuth();
  const actions = [
    { to: href("/students"), label: "Manage students", body: "Search, verify and review", icon: Users, perm: "students" as const },
    { to: href("/results"), label: "Test results", body: "Every submitted test", icon: ClipboardCheck, perm: "results" as const },
    { to: href("/subscriptions"), label: "Subscribers", body: "Approve plan requests", icon: Crown, perm: "subscriptions" as const },
    { to: href("/questions"), label: "Question bank", body: "Add or edit questions", icon: FileQuestion, perm: "questions" as const },
    { to: href("/import"), label: "Bulk import", body: "Upload a CSV of questions", icon: Upload, perm: "import.add" as const },
  ].filter((a) => can(user, a.perm));
  return (
    <Card className="h-full overflow-hidden">
      <CardHeader title="Quick actions" subtitle="Jump to everyday tasks" className="border-b border-navy-100 pb-2.5 sm:pb-3" />
      <div className="grid grid-cols-2 gap-px bg-navy-100 sm:grid-cols-1 sm:gap-0 sm:bg-transparent sm:divide-y sm:divide-navy-100 max-sm:[&>a:last-child:nth-child(odd)]:col-span-2">
        {actions.map((a) => (
          <Link key={a.to} href={a.to} className="group flex min-w-0 items-center gap-2 bg-white p-2.5 transition hover:bg-accent-50/40 sm:gap-3 sm:px-5 sm:py-3">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg icon-chip sm:h-8 sm:w-8">
              <a.icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-1.5 text-[12px] font-semibold leading-snug text-navy-900 sm:text-sm">
                <span className="truncate">{a.label}</span>
                <ArrowUpRight className="hidden h-3.5 w-3.5 shrink-0 text-navy-300 transition group-hover:text-navy-700 sm:block" />
              </span>
              <span className="mt-0.5 hidden truncate text-xs text-navy-500 sm:block">{a.body}</span>
            </span>
          </Link>
        ))}
      </div>
    </Card>
  );
}

function RoleHome() {
  const { user } = useAuth();
  const { t } = usePrefs();
  const links = user ? adminLinksFor(user, "/dashboard", t) : [];
  return (
    <>
      <PageHeader title="Dashboard" description="Your workspace tools." />
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
        {links.map((item) => (
          <Link key={item.to} href={item.to} className="group flex min-w-0 items-center gap-2.5 rounded-xl border border-navy-100 bg-white p-3 shadow-card transition hover:border-royal-300 hover:bg-royal-50/30 sm:rounded-2xl sm:p-4">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg icon-chip sm:h-9 sm:w-9">
              <item.icon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-navy-900">{item.label}</span>
            <ArrowUpRight className="hidden h-4 w-4 shrink-0 text-navy-300 transition group-hover:text-navy-700 sm:block" />
          </Link>
        ))}
      </div>
    </>
  );
}

export default function AdminAnalyticsPage() {
  const { user } = useAuth();
  const [desk, setDesk] = useState<"platform" | "review">("platform");
  const seesDashboard = can(user, "dashboard");
  const seesReviewDesk = can(user, "review_dashboard");
  const { data, loading, error, reload } = useAsync(() => adminService.analytics(), [], seesDashboard);
  const { href } = useSite();
  const seesResults = can(user, "results");
  const canManageQuestions = can(user, "questions");
  // Live overview (today, waiting work, latest messages and course results) requires full super_admin access.
  const seesOverview = !DEMO_MODE && user?.role === "super_admin";
  const overview = useAsync(() => (seesOverview ? adminService.overview() : Promise.resolve(null)), [seesOverview]);

  const deskToggle = seesDashboard && seesReviewDesk && (
    <div role="tablist" aria-label="Dashboard view" className="inline-flex shrink-0 items-center gap-0.5 rounded-xl bg-navy-100/80 p-1">
      {(
        [
          ["platform", "Overview"],
          ["review", "Review desk"],
        ] as const
      ).map(([k, lbl]) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={desk === k}
          onClick={() => setDesk(k)}
          className={cn(
            "h-7 rounded-lg px-2.5 text-[12px] font-semibold transition sm:h-8 sm:px-3 sm:text-[13px]",
            desk === k ? "bg-navy-900 text-white shadow-sm" : "text-navy-600 hover:bg-white/70 hover:text-navy-900",
          )}
        >
          {lbl}
        </button>
      ))}
    </div>
  );

  if (user && !seesDashboard && seesReviewDesk) return <ReviewDesk />;
  if (user && !seesDashboard && !seesReviewDesk) return <RoleHome />;
  if (seesDashboard && seesReviewDesk && desk === "review") return <ReviewDesk headerAction={deskToggle} />;

  return (
    <RequirePermission perm="dashboard">
      <PageHeader
        title="Dashboard"
        description="Platform overview at a glance."
        action={deskToggle}
      />
      {/* Both loads run together; the page appears once both are in, so the Today / Attention cards
          don't push the rest down a moment later. */}
      {loading || (seesOverview && overview.loading) ? (
        <CardSkeleton label="Loading dashboard…" lines={16} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn’t load analytics."} onRetry={reload} />
      ) : (
        <div className="space-y-3 sm:space-y-4">
          {seesOverview && overview.error && !overview.data && (
            <ErrorState message={overview.error.message} onRetry={overview.reload} />
          )}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4">
            <StatTile index={0} tone="violet" label="Total questions" value={data.totals.questions} format={formatCompact} exact={num} icon={<FileQuestion />} hint="All questions in the bank across every course" href={canManageQuestions ? href("/questions") : undefined} />
            <StatTile index={1} tone="indigo" label="Registered students" value={data.totals.students} format={formatCompact} exact={num} icon={<Users />} hint="Total student accounts registered on the platform" href={can(user, "students") ? href("/students") : undefined} />
            <StatTile index={2} tone="gold" label="Active subscribers" value={data.totals.activeSubscribers ?? 0} format={formatCompact} exact={num} icon={<Crown />} hint="Students with an active paid plan right now" href={can(user, "subscriptions") ? `${href("/subscriptions")}?status=active` : undefined} />
            <StatTile index={3} tone="success" label="Tests taken" value={data.totals.attempts} format={formatCompact} exact={num} icon={<Activity />} hint="Total submitted test attempts across all courses" href={can(user, "test_logs") ? href("/tests-taken") : undefined} />
          </div>

          {/* Today and the waiting work, side by side (super admin only). Phones skip the Today card. */}
          {overview.data && (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:gap-4 lg:grid-cols-2">
              <TodayCard data={overview.data} className="max-sm:hidden" />
              <AttentionCard data={overview.data} />
            </div>
          )}

          {/* Full width: the revenue graph. */}
          {can(user, "revenue") && (
            <RevenueAnalyticsPanel
              rightLink={
                <Link href={href("/revenue")} className="inline-flex items-center gap-1 text-sm font-semibold text-royal-700 hover:text-royal-900">
                  Full revenue <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
          )}

          {/* The latest queries / inquiries and the courses with the latest tests. */}
          {overview.data && (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
              <RecentMessagesCard data={overview.data} />
              <CourseResultsCard data={overview.data} />
            </div>
          )}

          {can(user, "courses") && <CoursesCard />}

          <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-4", seesResults ? "lg:grid-cols-2 xl:grid-cols-3" : "lg:grid-cols-2")}>
            {seesResults && <QuickActions />}
            <Card>
              <CardHeader title="Accuracy by subject" subtitle="Correct answers out of all answered" />
              <CardBody>
                {data.subjectAccuracy.length ? (
                  <BarList items={data.subjectAccuracy.map((s, i) => ({ label: s.subject, value: s.accuracy, color: SERIES[i % SERIES.length] }))} />
                ) : (
                  <p className="rounded-xl bg-surface px-4 py-8 text-center text-sm text-navy-500">No tests in the last 30 days.</p>
                )}
              </CardBody>
            </Card>
            <QuestionBankRingCard
              data={data}
              action={
                canManageQuestions ? (
                  <Link href={href("/questions")} className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:text-navy-900">
                    Manage <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                ) : undefined
              }
            />
          </div>
          {DEMO_MODE && <p className="text-xs text-navy-400">Demo mode shows sample aggregates.</p>}
        </div>
      )}
    </RequirePermission>
  );
}
