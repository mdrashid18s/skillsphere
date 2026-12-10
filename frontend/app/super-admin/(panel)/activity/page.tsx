"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  ChevronDown,
  Eye,
  FileText,
  Footprints,
  LogIn,
  LogOut,
  MousePointerClick,
  PlayCircle,
  RotateCcw,
  Route,
  Search,
  Timer,
  Undo2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { activityService, type ActivityItem, type ActivityQuery, type ActivityStudent } from "@/services/activity.service";
import { StudentPicker } from "@/components/admin/StudentPicker";
import { RequirePermission } from "@/components/admin/AdminShell";
import { selectSm } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { StatStrip } from "@/components/dashboard/StatStrip";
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

function localIsoDate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
}

function formatDayHeading(isoDate: string): { primary: string; tag?: string } {
  const todayIso = localIsoDate(0);
  const yesterdayIso = localIsoDate(-1);
  const formatted = new Date(`${isoDate}T12:00:00`).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  if (isoDate === todayIso) return { primary: formatted, tag: "Today" };
  if (isoDate === yesterdayIso) return { primary: formatted, tag: "Yesterday" };
  return { primary: formatted };
}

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

function DateActivityContent({
  date,
  filterQuery,
  filterKey,
  onChooseStudent,
  onSelectSession,
}: {
  date: string;
  filterQuery: ActivityQuery;
  filterKey: string;
  onChooseStudent: (a: ActivityItem) => void;
  onSelectSession: (sessionId: string) => void;
}) {
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [filterKey, date]);

  const log = useAsync(
    () =>
      activityService.list({
        ...filterQuery,
        from: date,
        to: date,
        page,
        perPage: 50,
      }),
    [date, page, filterKey],
  );

  if (log.loading && !log.data) {
    return <CardSkeleton lines={5} className="border-0 shadow-none" />;
  }
  if (log.error) {
    return (
      <div className="p-4">
        <ErrorState message={log.error.message} onRetry={log.reload} />
      </div>
    );
  }

  const items = log.data?.data ?? [];
  const total = log.data?.meta.total ?? 0;

  if (!items.length) {
    return <p className="px-4 py-6 text-center text-sm text-navy-400">No matching events on this date.</p>;
  }

  return (
    <div className="border-t border-navy-100 bg-white">
      <ol className="divide-y divide-navy-50">
        {items.map((a) => {
          const x = describe(a);
          return (
            <li key={a.id} className="flex gap-3 px-4 py-2.5 transition-colors hover:bg-surface/70">
              <span className={cn("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg", x.tone)}>
                <x.icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm text-navy-800">{x.text}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-navy-400">
                  <span className="tabular-nums font-medium text-navy-500">{time(a.at)}</span>
                  {a.userId ? (
                    <button
                      type="button"
                      onClick={() => onChooseStudent(a)}
                      className="font-semibold text-navy-700 hover:text-royal-700 hover:underline"
                      title="Show only this student"
                    >
                      {a.name ?? a.email}
                    </button>
                  ) : (
                    <span>Guest</span>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectSession(a.sessionId)}
                    className="rounded bg-navy-50 px-1.5 py-0.5 font-mono text-[11px] text-navy-500 hover:bg-navy-100 hover:text-navy-800"
                    title="Inspect this whole visit"
                  >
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
      {total > 50 && (
        <div className="border-t border-navy-100">
          <PaginationBar page={page} pageSize={50} total={total} onPageChange={setPage} loading={log.loading} />
        </div>
      )}
    </div>
  );
}

/** Where students go, what they do, where they go back or leave. Data from the activity_logs table. */
export default function ActivityPage() {
  const [days, setDays] = useState(7);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [userType, setUserType] = useState("");
  const [student, setStudent] = useState<ActivityStudent | null>(null);
  const userId = student?.id;
  const [sessionId, setSessionId] = useState<string | undefined>();
  const [activeOpen, setActiveOpen] = useState(false);
  const [expandedDates, setExpandedDates] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const uid = p.get("userId");
    // Opened from the Students list: load that student into the search box.
    if (uid) {
      activityService
        .students(uid)
        .then((r) => setStudent(r.find((x) => x.id === uid) ?? null))
        .catch(() => undefined);
    }
    setSessionId(p.get("sessionId") ?? undefined);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const filterQuery = useMemo<ActivityQuery>(
    () => ({
      days: sessionId ? undefined : days,
      q: search || undefined,
      category: category || undefined,
      userType: userType || undefined,
      userId,
      sessionId,
    }),
    [days, search, category, userType, userId, sessionId],
  );

  const filterKey = useMemo(
    () => JSON.stringify(filterQuery),
    [filterQuery],
  );

  const summary = useAsync(() => activityService.summary(days, userId), [days, userId]);
  const datesRes = useAsync(() => activityService.dates(filterQuery), [filterKey]);

  const dateList = datesRes.data ?? [];

  // Whenever dateList updates (new filters or initial load), keep ONLY the most recent date expanded by default.
  useEffect(() => {
    if (!dateList.length) {
      setExpandedDates({});
      return;
    }
    setExpandedDates({ [dateList[0].date]: true });
  }, [filterKey, dateList.length > 0 ? dateList[0].date : ""]);

  const toggleDate = (date: string) => {
    setExpandedDates((prev) => ({ ...prev, [date]: !prev[date] }));
  };

  const chooseFromLog = (a: ActivityItem) => {
    if (!a.userId) return;
    setStudent({ id: a.userId, name: a.name ?? a.email ?? "Student", email: a.email ?? "", mobile: a.phone, events: 0, lastSeen: a.at });
    setSessionId(undefined);
    window.history.replaceState(null, "", `${window.location.pathname}?userId=${a.userId}`);
  };

  const resetFilters = () => {
    setQ("");
    setSearch("");
    setCategory("");
    setUserType("");
    setSessionId(undefined);
    setStudent(null);
    window.history.replaceState(null, "", window.location.pathname);
  };

  const hasFilters = Boolean(q || search || category || userType || sessionId || student);
  const totalEvents = dateList.reduce((acc, item) => acc + item.count, 0);
  const s = summary.data;
  const activeUsersPager = usePagination(s?.activeUsers ?? [], 10);

  return (
    <RequirePermission perm="activity">
      <PageHeader
        title="Student activity"
        description="Pages students visit, how long they stay and what they do."
        action={
          <div className="inline-flex rounded-xl border border-navy-100 bg-white p-1 shadow-card">
            {[1, 7, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold transition", days === d ? "bg-navy-900 text-white" : "text-navy-500 hover:text-navy-900")}
              >
                {d === 1 ? "Today" : `${d} days`}
              </button>
            ))}
          </div>
        }
      />

      {/* Balanced top summary & student lookup row */}
      {student ? (
        <div className="mb-6">
          <StudentPicker
            value={student}
            onChange={(st) => {
              setStudent(st);
              setSessionId(undefined);
              window.history.replaceState(null, "", st ? `${window.location.pathname}?userId=${st.id}` : window.location.pathname);
            }}
            meta={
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
            }
          />
        </div>
      ) : (
        <div className="mb-6 grid gap-3 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            {summary.loading && !s ? (
              <div className="h-[74px] animate-pulse rounded-2xl bg-navy-100/70" />
            ) : summary.error || !s ? (
              <ErrorState message={summary.error?.message ?? "Couldn't load the summary."} onRetry={summary.reload} />
            ) : (
              <StatStrip className="grid-cols-1 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setActiveOpen(true)}
                  className="group flex items-center gap-3.5 px-5 py-4 text-left transition-colors hover:bg-navy-50/60 focus-visible:bg-navy-50 focus-visible:outline-none"
                  title="View active students"
                >
                  <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-success-50 text-success-600 ring-1 ring-success-200/70">
                    <Users className="h-4 w-4" />
                    <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-success-500 ring-2 ring-white" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-navy-500 group-hover:text-navy-700">Active students</p>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <span className="font-display text-2xl font-bold leading-none tabular-nums text-navy-900">
                        {s.students.toLocaleString("en-IN")}
                      </span>
                      <span className="truncate text-xs font-medium text-navy-400">
                        {days === 1 ? "today" : `in last ${days} days`}
                      </span>
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-3.5 px-5 py-4">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-royal-50 text-royal-600 ring-1 ring-royal-200/70">
                    <Eye className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-navy-500">Pages opened by students</p>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <span className="font-display text-2xl font-bold leading-none tabular-nums text-navy-900">
                        {s.pageViews.toLocaleString("en-IN")}
                      </span>
                      {s.students > 0 && (
                        <span className="truncate text-xs font-medium text-navy-400">
                          ~{Math.round((s.pageViews / s.students) * 10) / 10} per student
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </StatStrip>
            )}
          </div>

          <div className="min-w-0 lg:col-span-5">
            <StudentPicker
              value={student}
              onChange={(st) => {
                setStudent(st);
                setSessionId(undefined);
                window.history.replaceState(null, "", st ? `${window.location.pathname}?userId=${st.id}` : window.location.pathname);
              }}
            />
          </div>
        </div>
      )}

      <Card className="overflow-hidden">
        {/* Clean card title row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 px-5 py-4">
          <div>
            <h3 className="font-display text-[15px] font-semibold text-navy-900">Journey log</h3>
            <p className="text-xs text-navy-500">
              Latest date is expanded automatically. Click any older date below to open its activity.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!datesRes.loading && dateList.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-navy-100 bg-surface px-2.5 py-1 text-xs font-semibold tabular-nums text-navy-700">
                <span>{totalEvents.toLocaleString("en-IN")} events</span>
                <span className="text-navy-300">·</span>
                <span>{dateList.length} {dateList.length === 1 ? "date" : "dates"}</span>
              </span>
            )}
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-navy-200 bg-white px-2.5 py-1 text-xs font-semibold text-navy-700 transition hover:border-navy-300 hover:bg-surface"
              >
                <RotateCcw className="h-3 w-3" /> Reset filters
              </button>
            )}
          </div>
        </div>

        {/* One row from tablets up; on phones the search on its own line and the two filters side by side. */}
        <div className="grid grid-cols-2 gap-2 border-b border-navy-100 bg-surface/60 px-3 py-3 sm:flex sm:items-center sm:gap-2.5 sm:px-5">
          <div className="relative col-span-2 min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search page, button, student…"
              aria-label="Search activity"
              className="h-10 w-full rounded-xl border border-navy-200 bg-white pl-10 pr-8 text-sm text-navy-800 placeholder:text-navy-400 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-navy-400 hover:bg-navy-100 hover:text-navy-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select value={category} onChange={(e) => setCategory(e.target.value)} className={cn(selectSm, "w-full min-w-0 shrink-0 sm:w-48", student && "col-span-2")} aria-label="Event type">
            <option value="">All events</option>
            <option value="page">Pages opened</option>
            <option value="test">Tests</option>
            <option value="click">Button & link clicks</option>
            <option value="auth">Sign in / sign up</option>
            <option value="payment">Packages & payments</option>
            <option value="notes">Notes</option>
            <option value="error">Errors</option>
            <option value="navigation">Back / forward</option>
            <option value="form">Forms</option>
          </select>

          {!student && (
            <select value={userType} onChange={(e) => setUserType(e.target.value)} className={cn(selectSm, "w-full min-w-0 shrink-0 sm:w-40")} aria-label="Visitor type">
              <option value="">Everyone</option>
              <option value="student">Students only</option>
              <option value="guest">Guests only</option>
            </select>
          )}
        </div>

        {sessionId && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 bg-royal-50/50 px-5 py-2.5 text-sm">
            <span className="text-navy-700">
              Showing session <span className="font-mono font-semibold text-navy-900">{sessionId.slice(-8)}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                setSessionId(undefined);
                window.history.replaceState(null, "", student ? `${window.location.pathname}?userId=${student.id}` : window.location.pathname);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-navy-700 ring-1 ring-navy-200 hover:bg-surface"
            >
              <X className="h-3.5 w-3.5" /> Show all visits
            </button>
          </div>
        )}

        {/* Recent date expanded + older dates listed as collapsible dropdowns */}
        {datesRes.loading && !datesRes.data ? (
          <CardSkeleton lines={6} className="border-0 shadow-none" />
        ) : datesRes.error ? (
          <div className="p-4">
            <ErrorState message={datesRes.error.message} onRetry={datesRes.reload} />
          </div>
        ) : !dateList.length ? (
          <EmptyState
            icon={<Footprints className="h-5 w-5" />}
            title="No activity found"
            description={hasFilters ? "Try clearing your filters or expanding the time window." : "Visits are recorded as students and visitors use the site."}
            className="m-4"
          />
        ) : (
          <div className="divide-y divide-navy-100">
            {dateList.map(({ date, count }, idx) => {
              const isLatest = idx === 0;
              const isOpen = Boolean(expandedDates[date]);
              const label = formatDayHeading(date);

              return (
                <section key={date}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggleDate(date)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition-colors",
                      isOpen ? "bg-surface/90 hover:bg-surface" : "bg-white hover:bg-surface/60",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={cn(
                          "grid h-7 w-7 shrink-0 place-items-center rounded-lg",
                          isLatest ? "bg-navy-900 text-white" : "bg-navy-100 text-navy-600",
                        )}
                      >
                        <CalendarDays className="h-3.5 w-3.5" />
                      </span>
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-navy-900">{label.primary}</span>
                        {label.tag && (
                          <span className="rounded-md bg-royal-50 px-2 py-0.5 text-[11px] font-semibold text-royal-700 ring-1 ring-royal-200/70">
                            {label.tag}
                          </span>
                        )}
                        {isLatest && (
                          <span className="rounded-md bg-success-50 px-2 py-0.5 text-[11px] font-semibold text-success-700 ring-1 ring-success-200/70">
                            Latest
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="rounded-full bg-navy-50 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-navy-600">
                        {count.toLocaleString("en-IN")} {count === 1 ? "event" : "events"}
                      </span>
                      <ChevronDown className={cn("h-4 w-4 text-navy-400 transition-transform duration-200", isOpen && "rotate-180 text-navy-700")} />
                    </div>
                  </button>

                  {isOpen && (
                    <DateActivityContent
                      date={date}
                      filterQuery={filterQuery}
                      filterKey={filterKey}
                      onChooseStudent={chooseFromLog}
                      onSelectSession={(sid) => setSessionId(sid)}
                    />
                  )}
                </section>
              );
            })}
          </div>
        )}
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
