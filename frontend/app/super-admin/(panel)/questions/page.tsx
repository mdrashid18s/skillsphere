"use client";

import Link from "next/link";
import { ArrowRight, CirclePause, FileQuestion, Flag, GraduationCap, ListChecks, Plus, ShieldCheck, Target, Upload } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { QuestionBankBreakdown, num } from "@/components/admin/QuestionBankStats";
import { QuestionBankActions } from "@/components/admin/QuestionBankActions";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { StatTile } from "@/components/dashboard/StatTile";
import { StatStrip } from "@/components/dashboard/StatStrip";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { can } from "@/utils/rbac";
import { formatCompact } from "@/utils/format";

/**
 * Question Management → Summary: an overview of the bank (totals, difficulty, subjects) with the ways in —
 * "All questions" opens Manage Questions, the full list to search, add and edit.
 */
export default function QuestionBankOverviewPage() {
  const { href } = useSite();
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => adminService.analytics(), []);
  const review = useAsync(() => adminService.reviewSummary(), []);
  const b = data?.questionBreakdown;
  const all = href("/questions/all");

  const actions = [
    { to: all, title: "All questions", body: "Search, filter, edit or retire any question", icon: ListChecks, show: true, primary: true },
    { to: href("/questions/new"), title: "Add a question", body: "Full-page editor: formatting, formulas, tables and images", icon: Plus, show: can(user, "questions.add") },
    { to: href("/import"), title: "Bulk import", body: "Import many questions at once from a CSV or Word file", icon: Upload, show: can(user, "import.add") },
    { to: href("/reports"), title: "Reported questions", body: "Questions students flagged as wrong or unclear", icon: Flag, show: can(user, "reports") },
  ].filter((a) => a.show);

  return (
    <RequirePermission perm="questions">
      <PageHeader
        title="Summary"
        description="Question bank overview."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <QuestionBankActions />
          </div>
        }
      />

      {loading && !data ? (
        <CardSkeleton label="Loading question bank…" lines={12} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn’t load the question bank."} onRetry={reload} />
      ) : (
        <div className="space-y-3">
          {review.data && (review.data.pending > 0 || review.data.rejected > 0) && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-navy-100 bg-white p-3 shadow-card sm:flex-row sm:items-center sm:justify-between sm:rounded-2xl sm:p-4">
              <p className="flex items-start gap-2.5 text-sm text-navy-700">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-royal-600" />
                <span>
                  Questions go live only after a reviewer publishes them. <b>{review.data.pending}</b> waiting for review
                  {review.data.rejected > 0 && (
                    <>
                      , <b className="text-danger-700">{review.data.rejected}</b> sent back — fix and send them again
                    </>
                  )}
                  .
                </span>
              </p>
              <div className="flex shrink-0 gap-2">
                {review.data.rejected > 0 && (
                  <Link href={`${all}?status=rejected`} className="inline-flex h-9 items-center rounded-lg bg-danger-50 px-3 text-sm font-semibold text-danger-700 ring-1 ring-inset ring-danger-500/20 hover:bg-danger-100">
                    See sent back
                  </Link>
                )}
                {can(user, "review") && review.data.pending > 0 && (
                  <Link href={href("/review")} className="inline-flex h-9 items-center rounded-lg bg-royal-50 px-3 text-sm font-semibold text-royal-700 ring-1 ring-inset ring-royal-100 hover:bg-royal-100">
                    Review now
                  </Link>
                )}
              </div>
            </div>
          )}
          {/* Total = the active questions (the ones students get); inactive ones are counted on their own. */}
          <StatStrip className="grid-cols-2 lg:grid-cols-4">
            <StatTile index={0} tone="violet" label="Total questions" value={b?.active ?? data.totals.questions} format={formatCompact} exact={num} icon={<FileQuestion />} hint="Active questions — the ones students can get in a test" href={all} />
            <StatTile index={1} tone="slate" label="Inactive questions" value={b?.inactive ?? 0} format={formatCompact} exact={num} icon={<CirclePause />} hint="Drafts, in review, sent back and retired — not served" />
            <StatTile index={2} tone="indigo" label="Class questions" value={b?.classCount ?? 0} format={formatCompact} exact={num} icon={<GraduationCap />} hint="Questions for school classes" />
            <StatTile index={3} tone="info" label="Entrance questions" value={b?.entranceCount ?? 0} format={formatCompact} exact={num} icon={<Target />} hint="Questions for entrance exams" />
          </StatStrip>

          <QuestionBankBreakdown data={data} />

          <section>
            <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-400">Manage questions</h2>
            {/* Phones: a 2 × 2 grid of compact tiles (icon + name); the description shows from tablets up.
                An odd last tile spans the row so the grid never ends with a gap. */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 xl:grid-cols-4 max-xl:[&>a:last-child:nth-child(odd)]:col-span-2">
              {actions.map((a) => (
                <Link
                  key={a.title}
                  href={a.to}
                  className={
                    a.primary
                      ? "group flex min-w-0 flex-col items-start gap-2.5 rounded-2xl bg-navy-900 p-3.5 text-white sm:flex-row sm:gap-3 sm:p-4 shadow-card transition hover:bg-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60"
                      : "group flex min-w-0 flex-col items-start gap-2.5 rounded-2xl border border-navy-100 bg-white p-3.5 shadow-card sm:flex-row sm:gap-3 sm:p-4 transition hover:border-royal-300 hover:bg-royal-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60"
                  }
                >
                  <span className={a.primary ? "grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 sm:h-10 sm:w-10" : "grid h-9 w-9 shrink-0 place-items-center rounded-xl icon-chip sm:h-10 sm:w-10"}>
                    <a.icon className="h-5 w-5" />
                  </span>
                  <span className="w-full min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2 text-sm font-semibold leading-snug">
                      {a.title}
                      <ArrowRight className={a.primary ? "hidden h-4 w-4 shrink-0 opacity-70 transition group-hover:translate-x-0.5 sm:block" : "hidden h-4 w-4 shrink-0 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-navy-700 sm:block"} />
                    </span>
                    <span className={a.primary ? "mt-0.5 hidden text-xs text-white/70 sm:block" : "mt-0.5 hidden text-xs text-navy-500 sm:block"}>{a.body}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </RequirePermission>
  );
}
