"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Eye, FileText, Footprints, LogIn, LogOut, MousePointerClick, PlayCircle, Route, Timer, Undo2, Users, Wallet, X } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { activityService, type ActivityItem, type ActivityStudent } from "@/services/activity.service";
import { StudentPicker } from "@/components/admin/StudentPicker";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SearchInput, selectSm } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { Avatar } from "@/components/common/Avatar";
import { Card } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";
import { formatRelative } from "@/utils/format";

const seconds = (ms: number | null) => {
  if (ms == null) return "";
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};
const time = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** Icon and a readable sentence for one event. */
function describe(a: ActivityItem): { icon: typeof Eye; text: string; tone: string } {
  const k = `${a.category}.${a.action}`;
  switch (k) {
    case "page.view":
      return { icon: Eye, text: `Opened ${a.pageUrl}${a.referrer ? `  (from ${a.referrer})` : ""}`, tone: "bg-primary-50 text-primary-700" };
    case "page.leave":
      return { icon: Timer, text: `Left ${a.pageUrl} after ${seconds(a.durationMs)}`, tone: "bg-navy-50 text-navy-600" };
    case "page.exit":
      return { icon: LogOut, text: `Closed the site on ${a.pageUrl} after ${seconds(a.durationMs)}`, tone: "bg-warning-50 text-warning-700" };
    case "navigation.back":
      return { icon: Undo2, text: `Went back: ${a.label ?? `${a.referrer} → ${a.pageUrl}`}`, tone: "bg-accent-50 text-royal-700" };
    case "navigation.forward":
      return { icon: Route, text: `Went forward: ${a.label ?? a.pageUrl}`, tone: "bg-navy-50 text-navy-600" };
    case "auth.signin":
      return { icon: LogIn, text: a.status === "error" ? `Sign in failed: ${a.error ?? ""}` : "Signed in", tone: a.status === "error" ? "bg-danger-50 text-danger-700" : "bg-success-50 text-success-700" };
    case "auth.signup":
      return { icon: LogIn, text: `Sign up step ${a.step ?? ""}: ${a.label ?? ""}`, tone: "bg-success-50 text-success-700" };
    case "test.start":
      return { icon: PlayCircle, text: `Started test: ${a.label ?? ""}`, tone: "bg-success-50 text-success-700" };
    case "test.submit":
    case "test.auto_submit":
      return { icon: PlayCircle, text: a.action === "auto_submit" ? "Test auto-submitted (time up)" : "Submitted the test", tone: "bg-success-50 text-success-700" };
    case "test.left_window":
      return { icon: AlertTriangle, text: "Left the test window during a test", tone: "bg-warning-50 text-warning-700" };
    case "test.blocked":
      return { icon: Wallet, text: "Tried a test without free tests / package left", tone: "bg-warning-50 text-warning-700" };
    default:
      if (a.category === "click") return { icon: MousePointerClick, text: `Clicked ${a.action === "link" ? "link" : a.action}: “${a.label ?? ""}”${a.data?.href ? ` → ${String(a.data.href)}` : ""}`, tone: "bg-navy-50 text-navy-600" };
      if (a.category === "payment") return { icon: Wallet, text: `Package ${a.action}: ${a.label ?? ""}${a.error ? ` (${a.error})` : ""}`, tone: a.status === "error" ? "bg-danger-50 text-danger-700" : "bg-success-50 text-success-700" };
      if (a.category === "notes") return { icon: FileText, text: `Notes ${a.action === "open_pdf" ? "PDF opened" : "read"}: ${a.label ?? ""}`, tone: "bg-primary-50 text-primary-700" };
      if (a.category === "error") return { icon: AlertTriangle, text: `Error: ${a.error ?? a.action}`, tone: "bg-danger-50 text-danger-700" };
      if (a.category === "form") return { icon: MousePointerClick, text: `Submitted form: ${a.label ?? ""}`, tone: "bg-navy-50 text-navy-600" };
      return { icon: Footprints, text: `${a.category} · ${a.action}${a.label ? `: ${a.label}` : ""}`, tone: "bg-navy-50 text-navy-600" };
  }
}

/** Where students go, what they do, where they go back or leave. Data from the activity_logs table. */
export default function ActivityPage() {
  const [days, setDays] = useState(7);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [userType, setUserType] = useState("");
  const [student, setStudent] = useState<ActivityStudent | null>(null);
  const userId = student?.id;
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [activeOpen, setActiveOpen] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const uid = p.get("userId");
    // Opened from the Students list: load that student into the search box.
    if (uid)
      activityService
        .students(uid)
        .then((r) => setStudent(r.find((x) => x.id === uid) ?? null))
        .catch(() => undefined);
    setSessionId(p.get("sessionId") ?? undefined);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [search, category, status, userType, userId, sessionId]);

  const summary = useAsync(() => activityService.summary(days, userId), [days, userId]);
  const log = useAsync(
    () => activityService.list({ page, q: search || undefined, category: category || undefined, status: status || undefined, userType: userType || undefined, userId, sessionId }),
    [page, search, category, status, userType, userId, sessionId],
  );
  const items = log.data?.data ?? [];
  const total = log.data?.meta.total ?? 0;
  const who = items[0] && sessionId ? items[0].name ?? items[0].email ?? "Guest" : null;
  const chooseFromLog = (a: ActivityItem) => a.userId && setStudent({ id: a.userId, name: a.name ?? a.email ?? "Student", email: a.email ?? "", mobile: a.phone, events: 0, lastSeen: a.at });

  // Group the timeline by day.
  const groups: [string, ActivityItem[]][] = [];
  for (const a of items) {
    const d = day(a.at);
    const last = groups[groups.length - 1];
    if (last && last[0] === d) last[1].push(a);
    else groups.push([d, [a]]);
  }

  const s = summary.data;
  const activeUsersPager = usePagination(s?.activeUsers ?? [], 10);

  return (
    <RequirePermission perm="students.manage">
      <PageHeader
        title="Student activity"
        description="Pages students visit, how long they stay and what they do."
        action={
          <div className="inline-flex rounded-xl border border-navy-100 bg-white p-1">
            {[1, 7, 30].map((d) => (
              <button key={d} onClick={() => setDays(d)} className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold", days === d ? "bg-navy-900 text-white" : "text-navy-500 hover:text-navy-900")}>
                {d === 1 ? "Today" : `${d} days`}
              </button>
            ))}
          </div>
        }
      />

      <div className={cn("mb-6 flex flex-col gap-4", !student && "lg:flex-row lg:items-center lg:justify-between lg:gap-6")}>
        <div className={cn("min-w-0", !student && "lg:order-2 lg:max-w-md lg:flex-1")}>
          <StudentPicker
            value={student}
            onChange={(st) => {
              setStudent(st);
              setSessionId(undefined);
              window.history.replaceState(null, "", st ? `${window.location.pathname}?userId=${st.id}` : window.location.pathname);
            }}
            meta={
              student && (
                <div className="flex items-center gap-2.5 border-l border-navy-200/80 pl-4 pr-1">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-royal-50 text-royal-600 ring-1 ring-royal-200/70">
                    <Eye className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-navy-500">Pages opened</p>
                    <p className="font-display text-lg font-bold leading-tight tabular-nums text-navy-900">
                      {s ? s.pageViews.toLocaleString("en-IN") : "…"}
                      <span className="ml-1.5 text-xs font-medium text-navy-400">
                        {days === 1 ? "today" : `in last ${days} days`}
                      </span>
                    </p>
                  </div>
                </div>
              )
            }
          />
        </div>

        {!student &&
          (summary.loading && !s ? (
            <div className="h-12 w-full max-w-md animate-pulse rounded-xl bg-navy-100/70 lg:order-1" />
          ) : summary.error || !s ? (
            <ErrorState message={summary.error?.message ?? "Couldn't load the summary."} onRetry={summary.reload} />
          ) : (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 lg:order-1">
              <button
                type="button"
                onClick={() => setActiveOpen(true)}
                className="group -ml-2 flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 text-left transition hover:bg-navy-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60"
                title="View active users"
              >
                <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-success-50 text-success-600 ring-1 ring-success-200/70 transition group-hover:ring-success-300">
                  <Users className="h-4 w-4" />
                  <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full bg-success-500 ring-2 ring-surface" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-navy-500 group-hover:text-navy-700">Active students</p>
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className="font-display text-2xl font-bold leading-none tabular-nums text-navy-900">
                      {s.students.toLocaleString("en-IN")}
                    </span>
                    <span className="text-xs font-medium text-navy-400">
                      {days === 1 ? "today" : `in last ${days} days`}
                    </span>
                  </div>
                </div>
              </button>

              <div className="hidden h-9 w-px bg-navy-200/80 sm:block" aria-hidden />

              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-royal-50 text-royal-600 ring-1 ring-royal-200/70">
                  <Eye className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-navy-500">Pages opened by students</p>
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className="font-display text-2xl font-bold leading-none tabular-nums text-navy-900">
                      {s.pageViews.toLocaleString("en-IN")}
                    </span>
                    {s.students > 0 && (
                      <span className="text-xs font-medium text-navy-400">
                        ~{Math.round((s.pageViews / s.students) * 10) / 10} per student
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
      </div>

      <Card className="mt-8">
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-navy-900">Journey log</h3>
            <p className="text-sm text-navy-500">Newest first. Click a session to see that whole visit in order.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={q} onChange={setQ} placeholder="Page or button" />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={selectSm} aria-label="Event type">
              <option value="">All events</option>
              <option value="page">Pages</option>
              <option value="navigation">Back / forward</option>
              <option value="click">Clicks</option>
              <option value="auth">Sign in / sign up</option>
              <option value="test">Tests</option>
              <option value="payment">Packages</option>
              <option value="notes">Notes</option>
              <option value="form">Forms</option>
              <option value="error">Errors</option>
            </select>
            {!student && (
            <select value={userType} onChange={(e) => setUserType(e.target.value)} className={selectSm} aria-label="Visitor">
              <option value="">Everyone</option>
              <option value="student">Students</option>
              <option value="guest">Guests (not signed in)</option>
            </select>
            )}
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectSm} aria-label="Status">
              <option value="">Any status</option>
              <option value="success">Success</option>
              <option value="warning">Warning</option>
              <option value="error">Error</option>
            </select>
          </div>
        </div>

        {sessionId && (
          <div className="flex flex-wrap items-center gap-2 border-b border-navy-100 bg-surface px-4 py-2.5 text-sm">
            <span className="text-navy-600">
              Showing one visit
              {who ? `: ${who}` : ""}
              {sessionId ? ` · session ${sessionId}` : ""}
            </span>
            <button
              onClick={() => {
                setSessionId(undefined);
                window.history.replaceState(null, "", window.location.pathname);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-navy-700 hover:bg-navy-100"
            >
              <X className="h-3.5 w-3.5" /> Show all visits
            </button>
          </div>
        )}

        {log.loading && !log.data ? (
          <CardSkeleton lines={8} className="border-0 shadow-none" />
        ) : log.error ? (
          <div className="p-4">
            <ErrorState message={log.error.message} onRetry={log.reload} />
          </div>
        ) : !items.length ? (
          <EmptyState icon={<Footprints className="h-5 w-5" />} title="No activity yet" description="Visits are recorded as students and visitors use the site." className="m-4" />
        ) : (
          <div className="divide-y divide-navy-100">
            {groups.map(([d, list]) => (
              <section key={d}>
                <p className="border-b border-navy-100 bg-surface/80 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-navy-500">{d}</p>
                <ol>
                  {list.map((a) => {
                    const x = describe(a);
                    return (
                      <li key={a.id} className="flex gap-3 px-4 py-2.5 hover:bg-surface/70">
                        <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", x.tone)}>
                          <x.icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm text-navy-800">{x.text}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-navy-400">
                            <span className="tabular-nums">{time(a.at)}</span>
                            {a.userId ? (
                              <button onClick={() => chooseFromLog(a)} className="font-semibold text-navy-600 hover:underline" title="Show only this student">
                                {a.name ?? a.email}
                              </button>
                            ) : (
                              <span>Guest</span>
                            )}
                            <button onClick={() => setSessionId(a.sessionId)} className="font-mono hover:text-navy-700 hover:underline" title="See this whole visit">
                              {a.sessionId.slice(-8)}
                            </button>
                            {a.device && <span className="capitalize">{a.device}</span>}
                            {a.status !== "info" && <Badge tone={a.status === "error" ? "danger" : a.status === "warning" ? "warning" : "success"}>{a.status}</Badge>}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}

        <PaginationBar page={page} pageSize={50} total={total} onPageChange={setPage} loading={log.loading} />
      </Card>

      <Modal
        open={activeOpen}
        onClose={() => setActiveOpen(false)}
        title={`Active users (${s?.students ?? 0})`}
        description={days === 1 ? "Signed-in users who opened pages today. Click one to view their journey." : `Signed-in users who opened pages in the last ${days} days. Click one to view their journey.`}
        size="lg"
      >
        {!s?.activeUsers?.length ? (
          <p className="py-6 text-center text-sm text-navy-500">No active signed-in users in this period.</p>
        ) : (
          <div>
            <ul className="divide-y divide-navy-100">
              {activeUsersPager.items.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setStudent(u);
                      setSessionId(undefined);
                      setActiveOpen(false);
                      window.history.replaceState(null, "", `${window.location.pathname}?userId=${u.id}`);
                    }}
                    className="flex w-full items-center gap-3.5 rounded-xl px-2 py-3 text-left transition hover:bg-surface"
                  >
                    <Avatar name={u.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-navy-900">
                        {u.name} <span className="font-normal text-navy-400">· ID {u.id}</span>
                      </p>
                      <p className="truncate text-xs text-navy-500">
                        {u.email}
                        {u.mobile ? ` · ${u.mobile}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-xs font-semibold tabular-nums text-royal-700">{u.events.toLocaleString("en-IN")} pages</p>
                      {u.lastSeen && <p className="mt-0.5 text-[11px] text-navy-400">{formatRelative(u.lastSeen)}</p>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
            <PaginationBar
              page={activeUsersPager.page}
              pageSize={activeUsersPager.pageSize}
              total={activeUsersPager.total}
              onPageChange={activeUsersPager.setPage}
              className="-mx-6 mt-3 px-6 pb-0"
            />
          </div>
        )}
      </Modal>
    </RequirePermission>
  );
}
