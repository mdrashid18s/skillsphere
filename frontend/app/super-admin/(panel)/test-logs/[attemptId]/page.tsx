"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, Clock, EyeOff, Footprints, MousePointerClick, MoveRight, RotateCcw, ScrollText, Server } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testLogService, type TestLogEvent } from "@/services/testLog.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { EndBadge, RISKY, WarningsChip, clock, dateTime, describeEvent, span } from "@/components/admin/TestLogParts";
import { StatTile } from "@/components/dashboard/StatTile";
import { StatStrip } from "@/components/dashboard/StatStrip";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";

/** Shown with "Key moments": start, leaving the screen, warnings, the submit box and how it ended. */
const KEY = new Set([...RISKY, "started", "opened", "tab_visible", "window_focus", "fullscreen_enter", "submit_dialog_open", "submit_dialog_cancel", "submit_confirm", "time_up", "offline", "online", "page_close", "submitted"]);

/** "+04:05" from the start of the test. */
const offset = (iso: string, start: string) => {
  const s = Math.max(0, Math.round((new Date(iso).getTime() - new Date(start).getTime()) / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return h ? `+${h}:${mm}:${ss}` : `+${mm}:${ss}`;
};

/** One test, step by step: everything the student did from Start to submit. */
export default function TestLogDetailPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const [onlyKey, setOnlyKey] = useState(false);
  const { data, loading, error, reload } = useAsync(() => testLogService.show(attemptId), [attemptId]);
  const eventsPager = usePagination(onlyKey ? (data?.events ?? []).filter((e) => KEY.has(e.type)) : (data?.events ?? []), 25);

  const back = (
    <Link href="/super-admin/test-logs" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900">
      <ArrowLeft className="h-4 w-4" /> All test logs
    </Link>
  );

  if (loading && !data)
    return (
      <RequirePermission perm="test_logs">
        {back}
        <CardSkeleton lines={10} />
      </RequirePermission>
    );
  if (error || !data)
    return (
      <RequirePermission perm="test_logs">
        {back}
        <ErrorState message={error?.message ?? "Couldn't load this test log."} onRetry={reload} />
      </RequirePermission>
    );

  const a = data.attempt;
  const studentBackHref = a.student?.id ? `/super-admin/test-logs/students/${a.student.id}` : "/super-admin/test-logs";
  const c = a.counts;
  const events: TestLogEvent[] = onlyKey ? data.events.filter((e) => KEY.has(e.type)) : data.events;
  const leaves = c.tabSwitches + c.appSwitches + c.fullscreenExits;
  const device = data.events.find((e) => e.device)?.device;
  const ip = data.events.find((e) => e.ip)?.ip;

  return (
    <RequirePermission perm="test_logs">
      <Link href={studentBackHref} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" /> {a.student?.id ? "Back to student tests" : "All test logs"}
      </Link>

      {/* Who, which test, how it ended */}
      <Card className="mb-6 p-6">
        <div className="flex flex-col gap-4 border-b border-navy-100 pb-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-bold leading-snug text-navy-900 sm:text-2xl">{a.test.title}</h1>
            <p className="mt-1.5 text-sm text-navy-500">
              {a.test.subject} · {a.test.questions} questions · {a.test.durationMinutes} min
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <EndBadge a={a} />
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-navy-100 bg-surface px-2.5 py-1 text-xs font-medium text-navy-600">
              <span>Warnings</span>
              <WarningsChip a={a} />
            </div>
            {a.flagged && a.flaggedReviewedAt && (
              <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                Reviewed
              </span>
            )}
            {a.student && (
              <Link
                href={`/super-admin/activity?userId=${a.student.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-navy-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-700 transition hover:bg-surface hover:text-navy-900"
              >
                <Footprints className="h-3.5 w-3.5 text-navy-500" />
                Student&rsquo;s site activity
              </Link>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-3 [&>*]:min-w-0">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Student</p>
            <p className="mt-1 text-sm font-semibold text-navy-900">{a.student?.name ?? "Deleted student"}</p>
            {a.student && (
              <p className="mt-0.5 break-all text-xs text-navy-500">
                {a.student.email}
                {a.student.mobile ? ` · ${a.student.mobile}` : ""}
              </p>
            )}
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Session &amp; device</p>
            <p className="mt-1 text-xs text-navy-700">
              Started <span className="font-medium text-navy-900">{dateTime(a.startedAt)}</span>
              {a.submittedAt && (
                <>
                  {" · Ended "}
                  <span className="font-medium text-navy-900">{dateTime(a.submittedAt)}</span>
                </>
              )}
            </p>
            {(device || ip) && (
              <p className="mt-0.5 text-xs text-navy-500">
                {device ? <span className="capitalize">{device}</span> : null}
                {device && ip ? " · " : null}
                {ip ? <span className="font-mono">IP {ip}</span> : null}
              </p>
            )}
          </div>

          {a.score != null && (
            <div className="sm:text-left lg:text-right">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Score</p>
              <div className="mt-1 flex items-baseline gap-2.5 lg:justify-end">
                <span className="font-display text-2xl font-bold leading-none tabular-nums text-navy-900">
                  {a.score}/{a.maxScore}
                </span>
                {a.accuracy != null && (
                  <span className="text-sm font-medium text-navy-500">{Math.round(a.accuracy)}% accuracy</span>
                )}
              </div>
            </div>
          )}
        </div>
      </Card>

      <StatStrip className="mb-6 grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatTile index={0} tone="indigo" label="Time in test" value={a.durationSeconds} format={span} icon={<Clock />} />
        <StatTile index={1} tone="warning" label="Warnings used" value={a.warnings} icon={<AlertTriangle />} />
        <StatTile index={2} tone="danger" label="Left the screen" value={leaves} icon={<EyeOff />} hint={`${c.tabSwitches} tab/app switches, ${c.appSwitches} windows on top, ${c.fullscreenExits} full-screen exits · ${span(c.awaySeconds)} away in total`} />
        <StatTile index={3} tone="success" label="Answer clicks" value={c.answerClicks} icon={<MousePointerClick />} />
        <StatTile index={4} tone="violet" label="Question moves" value={c.moves} icon={<MoveRight />} />
        <StatTile index={5} tone="slate" label="Refreshes / reopened" value={c.refreshes} icon={<RotateCcw />} />
      </StatStrip>

      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-navy-900">Step-by-step log</h3>
            <p className="text-sm text-navy-500">
              {data.events.length.toLocaleString("en-IN")} events, oldest first. Time is from the start of the test. Options are as shown to the student (they are shuffled per student).
            </p>
          </div>
          <div className="inline-flex shrink-0 rounded-xl border border-navy-100 bg-white p-1">
            {[
              { v: false, l: "Everything" },
              { v: true, l: "Key moments" },
            ].map((o) => (
              <button key={o.l} onClick={() => setOnlyKey(o.v)} className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold", onlyKey === o.v ? "bg-navy-900 text-white" : "text-navy-500 hover:text-navy-900")}>
                {o.l}
              </button>
            ))}
          </div>
        </div>

        {!events.length ? (
          <EmptyState icon={<ScrollText className="h-5 w-5" />} title="Nothing logged" description="Tests started before the test log was added have no steps." className="m-4" />
        ) : (
          <>
            <ol className="divide-y divide-navy-50">
              {eventsPager.items.map((e) => {
                const x = describeEvent(e);
                return (
                  <li key={e.id} className={cn("flex gap-3 px-4 py-2.5", RISKY.has(e.type) && "bg-danger-50/30")}>
                    <span className="w-16 shrink-0 pt-1.5 text-right font-mono text-xs tabular-nums text-navy-400" title={clock(e.at)}>
                      {offset(e.at, a.startedAt)}
                    </span>
                    <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", x.tone)}>
                      <x.icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-sm text-navy-800">{x.text}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-navy-400">
                        <span className="tabular-nums">{clock(e.at)}</span>
                        {e.source === "server" && (
                          <span className="inline-flex items-center gap-1" title="Recorded by the server">
                            <Server className="h-3 w-3" /> server
                          </span>
                        )}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
            <PaginationBar
              page={eventsPager.page}
              pageSize={eventsPager.pageSize}
              total={eventsPager.total}
              onPageChange={eventsPager.setPage}
              onPageSizeChange={eventsPager.setPageSize}
              pageSizeOptions={[25, 50, 100]}
            />
          </>
        )}
      </Card>
    </RequirePermission>
  );
}
