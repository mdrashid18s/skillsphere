"use client";

import Link from "next/link";
import { Activity, ArrowRight, ArrowUpRight, ClipboardCheck, Crown, FileQuestion, Plus, Upload, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ButtonLink } from "@/components/common/Button";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Avatar } from "@/components/common/Avatar";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { StatTile } from "@/components/dashboard/StatTile";
import { ColumnChart } from "@/components/charts/ColumnChart";
import { BarList } from "@/components/charts/BarList";
import { DonutChart } from "@/components/charts/DonutChart";
import { SERIES } from "@/components/charts/palette";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { can } from "@/utils/rbac";
import { DEMO_MODE } from "@/utils/config";
import { cn } from "@/utils/cn";
import { formatDate, formatRelative } from "@/utils/format";

const num = (v: number) => Math.round(v).toLocaleString("en-IN");

/** Marks scored as a share of the maximum; negative when wrong answers cost more than right ones earned. */
const marksPercent = (score: number, max: number) => (max ? (score / max) * 100 : 0);
const formatPercent = (p: number) => `${Number.isInteger(Math.round(p * 10) / 10) ? Math.round(p) : (Math.round(p * 10) / 10).toFixed(1)}%`;

function accuracyTone(a: number) {
  return a >= 75 ? "bg-success-50 text-success-700" : a >= 50 ? "bg-warning-50 text-warning-700" : "bg-danger-50 text-danger-700";
}

/** Latest submitted tests across all students. */
function RecentResultsCard() {
  const { href } = useSite();
  const { data, loading } = useAsync(() => adminService.results(), []);
  const rows = (data ?? []).slice(0, 5);
  return (
    <Card className="flex h-full min-w-0 flex-col">
      <CardHeader
        title="Recent test results"
        subtitle="Latest submissions from all students"
        action={
          <Link href={href("/results")} className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:text-navy-900">
            View all <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        }
      />
      <CardBody className="flex-1">
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-navy-50" />
            ))}
          </div>
        ) : !rows.length ? (
          <p className="rounded-xl bg-surface px-4 py-8 text-center text-sm text-navy-500">No tests submitted yet. Results appear here as soon as students finish a test.</p>
        ) : (
          <ul className="divide-y divide-navy-100">
            {rows.map((r) => (
              <li key={r.attemptId} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <Avatar name={r.student} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-navy-900">{r.student}</p>
                  <p className="truncate text-xs text-navy-500">{r.title}</p>
                </div>
                <div className="hidden text-right sm:block">
                  <p className="text-sm font-semibold tabular-nums text-navy-900">
                    {r.score}
                    <span className="font-normal text-navy-400">/{r.maxScore}</span>
                  </p>
                  <p className="text-[11px] text-navy-400">
                    {formatRelative(r.submittedAt)} · {Math.round(r.accuracy)}% accuracy
                  </p>
                </div>
                <span className={cn("w-16 rounded-lg py-1 text-center text-xs font-bold tabular-nums", accuracyTone(marksPercent(r.score, r.maxScore)))} title="Marks scored out of the maximum (with negative marking)">
                  {formatPercent(marksPercent(r.score, r.maxScore))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function QuickActions() {
  const { href } = useSite();
  const { user } = useAuth();
  const actions = [
    { to: href("/students"), label: "Manage students", body: "Search, verify and review", icon: Users, perm: "students.manage" as const },
    { to: href("/results"), label: "Test results", body: "Every submitted test", icon: ClipboardCheck, perm: "results.view" as const },
    { to: href("/subscriptions"), label: "Subscriptions", body: "Approve plan requests", icon: Crown, perm: "subscriptions.manage" as const },
    { to: href("/questions"), label: "Question bank", body: "Add or edit questions", icon: FileQuestion, perm: "questions.manage" as const },
    { to: href("/import"), label: "Bulk import", body: "Upload a CSV of questions", icon: Upload, perm: "questions.import" as const },
  ].filter((a) => can(user?.role, a.perm));
  return (
    <Card className="h-full">
      <CardHeader title="Quick actions" subtitle="Jump to everyday tasks" />
      <CardBody className="grid gap-2.5">
        {actions.map((a) => (
          <Link key={a.to} href={a.to} className="group flex items-start gap-3 rounded-xl border border-navy-100 p-3.5 transition hover:border-accent-300 hover:bg-accent-50/40">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg icon-chip">
              <a.icon className="h-[18px] w-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2 text-sm font-semibold text-navy-900">
                {a.label} <ArrowUpRight className="h-3.5 w-3.5 text-navy-300 transition group-hover:text-navy-700" />
              </span>
              <span className="mt-0.5 block text-xs text-navy-500">{a.body}</span>
            </span>
          </Link>
        ))}
      </CardBody>
    </Card>
  );
}

export default function AdminAnalyticsPage() {
  const { data, loading, error, reload } = useAsync(() => adminService.analytics(), []);
  const { user } = useAuth();
  const { href } = useSite();
  const seesResults = can(user?.role, "results.view");
  const canManageQuestions = can(user?.role, "questions.manage");

  return (
    <RequirePermission perm="analytics.view">
      <PageHeader
        title="Dashboard"
        description="Questions, students, subscribers and all-time tests across the platform."
        action={
          canManageQuestions ? (
            <ButtonLink href={`${href("/questions")}?add=1`} leftIcon={<Plus className="h-4 w-4" />}>
              Add question
            </ButtonLink>
          ) : undefined
        }
      />
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <CardSkeleton key={i} lines={1} />
          ))}
        </div>
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn’t load analytics."} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile index={0} tone="violet" label="Total questions" value={data.totals.questions} format={num} icon={<FileQuestion />} href={canManageQuestions ? href("/questions") : undefined} />
            <StatTile index={1} tone="indigo" label="Registered students" value={data.totals.students} format={num} icon={<Users />} href={can(user?.role, "students.manage") ? href("/students") : undefined} />
            <StatTile index={2} tone="gold" label="Active subscribers" value={data.totals.activeSubscribers ?? 0} format={num} icon={<Crown />} href={can(user?.role, "subscriptions.manage") ? `${href("/subscriptions")}?status=active` : undefined} />
            <StatTile index={3} tone="success" label="Tests taken" value={data.totals.attempts} format={num} icon={<Activity />} href={seesResults ? href("/results") : undefined} />
          </div>

          <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-6", seesResults && "xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]")}>
            <Card>
              <CardHeader title="Tests taken per day" subtitle="Last 30 days" />
              <CardBody>
                <ColumnChart ariaLabel="Tests taken per day, last 30 days" data={data.attemptsByDay.map((d) => ({ label: formatDate(d.date), value: d.attempts }))} />
              </CardBody>
            </Card>
            {seesResults && <RecentResultsCard />}
          </div>

          <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-6", seesResults ? "lg:grid-cols-2 xl:grid-cols-3" : "lg:grid-cols-2")}>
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
            <Card className="flex h-full flex-col">
              <CardHeader
                title="Question bank by difficulty"
                subtitle="Questions students can be served"
                action={
                  canManageQuestions ? (
                    <Link href={href("/questions")} className="inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:text-navy-900">
                      Manage <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : undefined
                }
              />
              <CardBody className="flex flex-1 flex-col justify-between gap-5">
                <DonutChart
                  ariaLabel="Questions by difficulty"
                  size={172}
                  thickness={20}
                  formatValue={num}
                  center={
                    <div>
                      <div className="font-display text-2xl font-bold tabular-nums text-navy-900">{num(data.totals.questions)}</div>
                      <div className="text-[11px] font-medium text-navy-400">Questions</div>
                    </div>
                  }
                  slices={[
                    { label: "Easy", value: data.difficultyMix.easy, color: "#059669" },
                    { label: "Medium", value: data.difficultyMix.medium, color: "#d97706" },
                    { label: "Hard", value: data.difficultyMix.hard, color: "#dc2626" },
                  ]}
                />

                {data.questionBreakdown && (
                  <div className="space-y-4 border-t border-navy-100 pt-4">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div className="rounded-xl bg-surface px-3 py-2.5">
                        <p className="text-[11px] font-medium text-navy-500">Active live</p>
                        <p className="mt-0.5 flex items-baseline justify-between gap-2 tabular-nums">
                          <span className="text-base font-bold text-emerald-700">{num(data.questionBreakdown.active)}</span>
                          <span className="text-[11px] text-navy-400">
                            {data.totals.questions ? `${Math.round((data.questionBreakdown.active / data.totals.questions) * 100)}%` : "0%"}
                          </span>
                        </p>
                      </div>
                      <div className="rounded-xl bg-surface px-3 py-2.5">
                        <p className="text-[11px] font-medium text-navy-500">Class plans</p>
                        <p className="mt-0.5 text-base font-bold tabular-nums text-navy-900">{num(data.questionBreakdown.classCount)}</p>
                      </div>
                      <div className="rounded-xl bg-surface px-3 py-2.5">
                        <p className="text-[11px] font-medium text-navy-500">Entrance exams</p>
                        <p className="mt-0.5 text-base font-bold tabular-nums text-navy-900">{num(data.questionBreakdown.entranceCount)}</p>
                      </div>
                    </div>

                    {data.questionBreakdown.topSubjects.length > 0 && (
                      <div>
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-navy-400">Top subjects in bank</p>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                          {Object.values(
                            data.questionBreakdown.topSubjects.reduce<Record<string, { subject: string; count: number }>>((acc, s) => {
                              const key = s.subject.trim().toLowerCase();
                              if (!acc[key]) acc[key] = { subject: s.subject.trim(), count: 0 };
                              acc[key].count += s.count;
                              return acc;
                            }, {}),
                          )
                            .sort((a, b) => b.count - a.count)
                            .map((s) => (
                              <div key={s.subject} className="flex items-center justify-between gap-2 border-b border-navy-100/70 py-1">
                                <span className="truncate text-navy-700">{s.subject}</span>
                                <span className="shrink-0 font-semibold tabular-nums text-navy-900">{num(s.count)}</span>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </CardBody>
            </Card>
          </div>
          {DEMO_MODE && <p className="text-xs text-navy-400">Demo mode shows sample aggregates.</p>}
        </div>
      )}
    </RequirePermission>
  );
}
