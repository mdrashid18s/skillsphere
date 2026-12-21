"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "@/hooks/useNavRouter";
import { AlertTriangle, ArrowLeft, BarChart3, Clock, EyeOff, Footprints, MousePointerClick, MoveRight, RotateCcw, ScrollText, Server } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testLogService, type TestLogEvent } from "@/services/testLog.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { EndBadge, RISKY, clock, dateTime, describeEvent, span } from "@/components/admin/TestLogParts";
import { StatTile } from "@/components/dashboard/StatTile";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { Card } from "@/components/common/Card";
import { Badge, StudentIdBadge } from "@/components/common/Badge";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { testResultHref } from "@/utils/testResultPath";
import { cn } from "@/utils/cn";
import { useRouteParams } from "@/hooks/useRouteParams";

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

/** "10 Dec 2026" */
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
/** "11:52 am" */
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const sameDay = (x: string, y: string) => new Date(x).toDateString() === new Date(y).toDateString();

/** One test, step by step: everything the student did from Start to submit. */
export default function TestLogDetailPage() {
  const { attemptId } = useRouteParams<{ attemptId: string }>();
  const router = useRouter();
  const [onlyKey, setOnlyKey] = useState(false);
  const { data, loading, error, reload } = useAsync(() => testLogService.show(attemptId), [attemptId]);
  const eventsPager = usePagination(onlyKey ? (data?.events ?? []).filter((e) => KEY.has(e.type)) : (data?.events ?? []), 25);

  const back = (
    <Link href="/dashboard/test-logs" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900">
      <ArrowLeft className="h-4 w-4" /> Back
    </Link>
  );

  if (loading && !data)
    return (
      <RequirePermission perm="test_logs">
        {back}
        <CardSkeleton label="Loading test log…" lines={10} />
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
  const c = a.counts;
  const events: TestLogEvent[] = onlyKey ? data.events.filter((e) => KEY.has(e.type)) : data.events;
  const leaves = c.tabSwitches + c.appSwitches + c.fullscreenExits;
  const device = data.events.find((e) => e.device)?.device;
  const ip = data.events.find((e) => e.ip)?.ip;

  const warnTone = !a.screenLock ? "neutral" : a.warnings === 0 ? "neutral" : a.warnings > a.maxWarnings ? "danger" : "warning";
  const acc = a.accuracy == null ? null : Math.round(a.accuracy);
  const label = "text-[10.5px] font-semibold uppercase tracking-wider text-navy-400 sm:text-[11px]";

  return (
    <RequirePermission perm="test_logs">
      {/* Back, and how the test ended */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/dashboard/test-logs"
          onClick={(e) => {
            if (window.history.length > 1) {
              e.preventDefault();
              router.back();
            }
          }}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <EndBadge a={a} />
          <Badge tone={warnTone}>{a.screenLock ? `Warnings ${Math.min(a.warnings, a.maxWarnings + 1)}/${a.maxWarnings}` : "Lock off"}</Badge>
          {a.flagged && a.flaggedReviewedAt && <Badge tone="success">Reviewed</Badge>}
        </div>
      </div>

      {/* The test */}
      <Card className="mb-3 p-3.5 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex min-w-0 rounded-lg bg-navy-50 px-2.5 py-1 text-xs font-semibold text-navy-600">
            <span className="truncate">{`${a.test.subject ?? "General"} · ${a.test.questions} Qs · ${a.test.durationMinutes} min`}</span>
          </span>
          {a.student && (
            <div className="flex shrink-0 items-center gap-1.5">
              {a.status !== "in_progress" && (
                <Link
                  href={testResultHref(a.id, a.student.id)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-navy-200 bg-white px-2.5 text-xs font-semibold text-navy-700 transition hover:bg-surface hover:text-navy-900"
                >
                  <BarChart3 className="h-3.5 w-3.5 text-navy-500" />
                  View result
                </Link>
              )}
              <Link
                href={`/dashboard/activity?userId=${a.student.id}`}
                title="Student’s site activity"
                aria-label="Student’s site activity"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-navy-200 bg-white text-navy-500 transition hover:bg-surface hover:text-navy-900"
              >
                <Footprints className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>
        <h1 className="mt-2 font-display text-lg font-bold leading-snug text-navy-900 sm:text-2xl">{a.test.title}</h1>
      </Card>

      {/* Who, when, on what, and the score */}
      <Card className="mb-3 p-3.5 sm:p-5">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold text-navy-900">
          <span>{a.student?.name ?? "Deleted student"}</span>
          <StudentIdBadge id={a.student?.code} className="text-[11px]" />
        </p>
        {a.student && (
          <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-xs text-navy-500">
            <span className="min-w-0 break-all">{a.student.email}</span>
            {a.student.mobile && <span className="whitespace-nowrap">{`· ${a.student.mobile}`}</span>}
          </p>
        )}
        <div className="mt-2.5 grid grid-cols-3 gap-2.5 border-t border-navy-100 pt-2.5 sm:gap-3 sm:pt-3 [&>*]:min-w-0">
          <div>
            <p className={label}>Session</p>
            <p className="mt-1 text-xs font-semibold text-navy-900 sm:text-sm">{day(a.startedAt)}</p>
            <p className="mt-0.5 text-xs text-navy-600">
              {a.submittedAt ? `${time(a.startedAt)} – ${sameDay(a.startedAt, a.submittedAt) ? time(a.submittedAt) : dateTime(a.submittedAt)}` : `${time(a.startedAt)} – now`}
            </p>
          </div>
          <div>
            <p className={label}>Device</p>
            <p className="mt-1 text-xs font-semibold capitalize text-navy-900 sm:text-sm">{device ?? "—"}</p>
            {ip && <p className="mt-0.5 break-all font-mono text-[11px] text-navy-500">IP {ip}</p>}
          </div>
          <div>
            <p className={label}>Score</p>
            {a.score != null ? (
              <>
                <p className="mt-1 font-display text-xl font-bold leading-none tabular-nums text-navy-900 sm:text-2xl">{`${a.score}/${a.maxScore}`}</p>
                {acc != null && (
                  <Badge tone={acc >= 70 ? "success" : acc >= 40 ? "warning" : "danger"} className="mt-1.5 px-2 text-[11px]">
                    {`${acc}% accuracy`}
                  </Badge>
                )}
              </>
            ) : (
              <p className="mt-1 text-xs text-navy-500">Not submitted</p>
            )}
          </div>
        </div>
      </Card>

      <div className="mb-3 grid grid-cols-3 gap-2 sm:gap-3 lg:grid-cols-6">
        <StatTile dense index={0} tone="indigo" label="Time in test" value={a.durationSeconds} format={span} icon={<Clock />} hint="From start to submit" />
        <StatTile dense index={1} tone="warning" label="Warnings" value={a.warnings} icon={<AlertTriangle />} hint="Screen-lock warnings used" />
        <StatTile dense index={2} tone="danger" label="Left screen" value={leaves} icon={<EyeOff />} hint={`${c.tabSwitches} tab/app switches, ${c.appSwitches} windows on top, ${c.fullscreenExits} full-screen exits · ${span(c.awaySeconds)} away`} />
        <StatTile dense index={3} tone="success" label="Clicks" value={c.answerClicks} icon={<MousePointerClick />} hint="Options clicked or changed" />
        <StatTile dense index={4} tone="violet" label="Moves" value={c.moves} icon={<MoveRight />} hint="Moves between questions (next, previous, palette)" />
        <StatTile dense index={5} tone="slate" label="Refreshes" value={c.refreshes} icon={<RotateCcw />} hint="Reloads or reopened" />
      </div>

      <Card>
        <div className="flex items-center justify-between gap-2 border-b border-navy-100 p-3.5 sm:p-4">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 font-display text-[15px] font-semibold text-navy-900">
              <span className="truncate">Step-by-step log</span>
              <span className="hidden shrink-0 rounded-md bg-navy-50 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-navy-600 min-[400px]:inline">
                {`${data.events.length.toLocaleString("en-IN")} events`}
              </span>
            </h3>
            <p className="mt-0.5 truncate text-xs text-navy-400">Oldest first · timed from test start</p>
          </div>
          <div className="inline-flex shrink-0 rounded-xl border border-navy-100 bg-white p-0.5 sm:p-1">
            {[
              { v: false, l: "Everything", s: "All" },
              { v: true, l: "Key moments", s: "Key" },
            ].map((o) => (
              <button
                key={o.l}
                type="button"
                onClick={() => setOnlyKey(o.v)}
                aria-pressed={onlyKey === o.v}
                className={cn("rounded-lg px-2.5 py-1.5 text-xs font-semibold sm:px-3", onlyKey === o.v ? "bg-navy-900 text-white" : "text-navy-500 hover:text-navy-900")}
              >
                <span className="sm:hidden">{o.s}</span>
                <span className="hidden sm:inline">{o.l}</span>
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
                  <li key={e.id} className={cn("flex gap-2.5 px-3.5 py-2.5 sm:gap-3 sm:px-4", RISKY.has(e.type) && "bg-danger-50/30")}>
                    <span className="hidden w-16 shrink-0 pt-1.5 text-right font-mono text-xs tabular-nums text-navy-400 sm:block" title={clock(e.at)}>
                      {offset(e.at, a.startedAt)}
                    </span>
                    <span className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg sm:h-8 sm:w-8", x.tone)}>
                      <x.icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[13px] text-navy-800 sm:text-sm">{x.text}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-navy-400">
                        <span className="font-mono tabular-nums sm:hidden">{offset(e.at, a.startedAt)}</span>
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
