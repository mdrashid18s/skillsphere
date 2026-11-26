"use client";

import { useParams } from "next/navigation";
import { Award, CalendarDays, CheckCircle2, Clock, Target, TrendingDown, TrendingUp } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { parentService } from "@/services/features.service";
import { Logo } from "@/components/common/Logo";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { scoreColor } from "@/utils/scoreColor";
import { formatDate } from "@/utils/format";

function Stat({ icon: Icon, label, value, note }: { icon: typeof Award; label: string; value: string; note?: string }) {
  return (
    <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-navy-500">{label}</p>
        <span className="grid h-9 w-9 place-items-center rounded-xl icon-chip">
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-2 font-display text-3xl font-bold text-navy-900">{value}</p>
      {note && <p className="mt-1 text-xs text-navy-500">{note}</p>}
    </div>
  );
}

/** Read-only progress page a parent opens from the private link (no sign-in). */
export default function ParentReportPage() {
  const { token } = useParams<{ token: string }>();
  const { data, loading, error, reload } = useAsync(() => parentService.publicReport(token), [token]);

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-navy-100 bg-white">
        <div className="container flex h-16 items-center justify-between">
          <Logo />
          <span className="text-xs font-semibold uppercase tracking-wider text-accent-700">Parent report</span>
        </div>
      </header>
      <main className="container max-w-4xl py-8 sm:py-12">
        {loading && !data ? (
          <div className="space-y-4">
            <CardSkeleton lines={2} />
            <CardSkeleton lines={4} />
          </div>
        ) : error || !data ? (
          <ErrorState message={error?.message ?? "This report link is not valid any more."} onRetry={reload} />
        ) : (
          <div className="space-y-8">
            <section>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-700">Progress report</p>
              <h1 className="mt-2 font-display text-3xl font-bold text-navy-900">{data.student.firstName}&rsquo;s progress</h1>
              <p className="mt-2 text-sm text-navy-500">
                {[data.student.class, data.student.targetExam].filter(Boolean).join(" · ") || "SkillSphere student"} · {data.totalTests} tests taken in total · updated {formatDate(data.generatedAt, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </p>
            </section>

            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat icon={Award} label="Skill score" value={data.skill !== null ? String(data.skill) : "—"} note={data.week.skillChange ? `${data.week.skillChange > 0 ? "+" : ""}${data.week.skillChange} this week (out of 1000)` : "Out of 1000"} />
              <Stat icon={CalendarDays} label="Tests this week" value={String(data.week.tests)} note={`${data.month.tests} in the last 30 days`} />
              <Stat icon={Target} label="Average marks · 30 days" value={`${data.month.avgPercent}%`} note={`${data.month.accuracy}% of answered questions correct`} />
              <Stat icon={Clock} label="Practice time · 30 days" value={`${Math.floor(data.month.minutes / 60)}h ${data.month.minutes % 60}m`} />
            </section>

            <section className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
                <h2 className="flex items-center gap-2 font-display font-semibold text-navy-900">
                  <TrendingUp className="h-4 w-4 text-success-600" /> Doing well in
                </h2>
                {data.month.strong.length ? (
                  <ul className="mt-3 space-y-1.5 text-sm text-navy-700">
                    {data.month.strong.map((t) => (
                      <li key={t} className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-success-600" /> {t}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-navy-500">Strong topics show here after a few more tests.</p>
                )}
              </div>
              <div className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
                <h2 className="flex items-center gap-2 font-display font-semibold text-navy-900">
                  <TrendingDown className="h-4 w-4 text-warning-600" /> Needs more practice
                </h2>
                {data.month.weak.length ? (
                  <ul className="mt-3 space-y-1.5 text-sm text-navy-700">
                    {data.month.weak.map((t) => (
                      <li key={t} className="flex items-center gap-2">
                        <Target className="h-4 w-4 text-warning-600" /> {t}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-navy-500">Nothing flagged in the last 30 days.</p>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
              <h2 className="font-display font-semibold text-navy-900">Recent tests</h2>
              {data.recent.length ? (
                <ul className="mt-3 divide-y divide-navy-100">
                  {data.recent.map((r, i) => (
                    <li key={i} className="flex items-center gap-4 py-3 text-sm">
                      <span className="w-14 shrink-0 font-display font-bold tabular-nums" style={{ color: scoreColor(r.percent, 100) }}>
                        {Math.round(r.percent)}%
                      </span>
                      <span className="min-w-0 flex-1 truncate text-navy-800">{r.title ?? "Test"}</span>
                      <span className="shrink-0 text-xs text-navy-500">{formatDate(r.date)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState icon={<CalendarDays className="h-5 w-5" />} title="No tests in the last 30 days" description="Encourage one test a week: regular practice moves the skill score." />
              )}
            </section>

            <p className="text-center text-xs text-navy-400">Only the first name and study numbers are shown. This page is private to whoever has the link.</p>
          </div>
        )}
      </main>
    </div>
  );
}
