"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, Eye, FileText, Footprints, LogIn, LogOut, MousePointerClick, PlayCircle, Route, Timer, Undo2, Users, Wallet, X } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { activityService, type ActivityItem, type ActivityStudent } from "@/services/activity.service";
import { StudentPicker } from "@/components/admin/StudentPicker";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SearchInput, selectSm } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";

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
      return { icon: Undo2, text: `Went back: ${a.label ?? `${a.referrer} → ${a.pageUrl}`}`, tone: "bg-accent-50 text-accent-700" };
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

/** "1 time" / "3 times". */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function Ranked({ title, rows }: { title: string; rows: { page: string | null; value: number; text: string; note?: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody>
        {rows.length ? (
          <ul className="space-y-2.5">
            {rows.map((r) => (
              <li key={`${r.page}`}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="truncate font-medium text-navy-800">{r.page ?? "—"}</span>
                  <span className="shrink-0 tabular-nums text-navy-500">
                    {r.text}
                    {r.note && <span className="ml-1 text-xs text-navy-400">{r.note}</span>}
                  </span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-navy-50">
                  <div className="h-full rounded-full bg-navy-800" style={{ width: `${(r.value / max) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-navy-500">No data yet.</p>
        )}
      </CardBody>
    </Card>
  );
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
  const pages = Math.max(1, Math.ceil(total / 50));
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

  return (
    <RequirePermission perm="students.manage">
      <PageHeader
        title="Student activity"
        description="Every visit: which pages students open, how long they stay, where they go back or leave, and what they click or do."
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

      <div className="mb-6">
        <StudentPicker
          value={student}
          onChange={(st) => {
            setStudent(st);
            setSessionId(undefined);
            window.history.replaceState(null, "", st ? `${window.location.pathname}?userId=${st.id}` : window.location.pathname);
          }}
        />
      </div>

      {summary.loading && !s ? (
        <CardSkeleton lines={3} />
      ) : summary.error || !s ? (
        <ErrorState message={summary.error?.message ?? "Couldn't load the summary."} onRetry={summary.reload} />
      ) : (
        <div className="space-y-6">
          <div className={cn("grid gap-4 sm:grid-cols-2", student ? "lg:grid-cols-3" : "lg:grid-cols-4")}>
            {[
              { l: "Visits (sessions)", v: s.sessions, i: Footprints },
              ...(student ? [] : [{ l: "Students active", v: s.students, i: Users }]),
              { l: "Pages opened", v: s.pageViews, i: Eye },
              { l: "Errors seen", v: s.errors, i: AlertTriangle },
            ].map((x) => (
              <div key={x.l} className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wider text-navy-400">{x.l}</p>
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-navy-900 text-accent-300">
                    <x.i className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-2 font-display text-2xl font-bold tabular-nums text-navy-900">{x.v.toLocaleString("en-IN")}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            <Ranked title="Most opened pages" rows={s.topPages.map((p) => ({ page: p.page, value: p.views, text: plural(p.views, "view", "views"), note: `· ${plural(p.visitors, "visitor", "visitors")}` }))} />
            <Ranked title="Average time on page" rows={s.avgTimeOnPage.map((p) => ({ page: p.page, value: p.avgSeconds, text: seconds(p.avgSeconds * 1000), note: `· ${plural(p.leaves, "visit", "visits")}` }))} />
            <Ranked title={student ? "Pages they went back from" : "Pages students went back from"} rows={s.backFrom.map((p) => ({ page: p.page, value: p.count, text: plural(p.count, "time", "times") }))} />
            <Ranked title={student ? "Pages where they closed the site" : "Pages where students closed the site"} rows={s.exitPages.map((p) => ({ page: p.page, value: p.count, text: plural(p.count, "time", "times") }))} />
          </div>
        </div>
      )}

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
                <p className="sticky top-16 z-10 bg-white/95 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-navy-400 backdrop-blur">{d}</p>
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

        {total > 50 && (
          <div className="flex items-center justify-between gap-3 border-t border-navy-100 px-4 py-3 text-sm text-navy-500">
            <span>
              {total.toLocaleString("en-IN")} events · page {page} / {pages}
            </span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1 || log.loading} leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => setPage((p) => p - 1)}>
                Newer
              </Button>
              <Button size="sm" variant="outline" disabled={page >= pages || log.loading} onClick={() => setPage((p) => p + 1)}>
                Older
              </Button>
            </span>
          </div>
        )}
      </Card>
    </RequirePermission>
  );
}
