"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";

import { ArrowLeft, CheckCircle2, CircleCheck, ClipboardList, CreditCard, FileText, Gift, Info, Loader2, PenLine, Trophy, UsersRound } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { adminSubscriptionService, subscriptionService } from "@/services/subscription.service";
import { testService } from "@/services/test.service";
import { practiceService } from "@/services/extras.service";
import { useToast } from "@/contexts/ToastContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { AttemptChip, TestAttemptCard, attemptTimeOf } from "@/components/admin/TestAttemptCard";
import { span } from "@/components/admin/TestLogParts";
import { SelectMenu } from "@/components/common/SelectMenu";
import { StudentDetails } from "@/components/admin/StudentDetailsPanel";
import { MODE_LABEL } from "@/components/performance/DetailedReport";
import { Avatar } from "@/components/common/Avatar";
import { Badge, StudentIdBadge } from "@/components/common/Badge";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState, Loader } from "@/components/common/Feedback";
import { formatDate, formatRelative } from "@/utils/format";
import { scoreColor } from "@/utils/scoreColor";
import { cn } from "@/utils/cn";
import type { AttemptListItem } from "@/types/test";
import type { Subscription } from "@/types/subscription";
import { useRouteParams } from "@/hooks/useRouteParams";

/*
 * Admin → Students → a student: only what the admin needs. A menu under the student's name — Tests,
 * Marks, Rank, Free tests, Plans, Parent — each button with its number, opening its details below.
 * Tests, rank and free tests come from the student's own API, read as that student (read-only,
 * `viewAs`; see ViewAsStudent on the API).
 */

type Mode = keyof typeof MODE_LABEL;
type Tab = "tests" | "marks" | "rank" | "plans" | "parent";
type Kind = "all" | "free" | "paid";
/** Plan picker values besides a plan's id. */
const ALL = "all";
const FREE = "free";
const OLDER = "older";
const modeOf = (t: AttemptListItem): Mode => t.mode ?? "topic";
const day = (iso: string) => formatDate(iso, { day: "numeric", month: "short", year: "numeric" });
const pct = (p: number | null | undefined) => (p == null ? "—" : `${p.toFixed(1)}%`);

/** Marks of a group of tests: obtained, maximum, average % and accuracy. */
function marksOf(tests: AttemptListItem[]) {
  const n = tests.length;
  return {
    tests: n,
    obtained: tests.reduce((s, t) => s + t.score, 0),
    max: tests.reduce((s, t) => s + t.maxScore, 0),
    avg: n ? tests.reduce((s, t) => s + (t.percent ?? 0), 0) / n : null,
    accuracy: n ? tests.reduce((s, t) => s + t.accuracy, 0) / n : null,
  };
}

export default function AdminStudentPage() {
  const { studentId } = useRouteParams<{ studentId: string }>();
  const toast = useToast();
  // The admin's row of the student (status, plans to give or change).
  const row = useAsync(async () => (await adminService.students()).find((s) => s.id === studentId) ?? null, [studentId]);
  const tests = useAsync(() => testService.list(studentId), [studentId]);
  const access = useAsync(() => subscriptionService.summary(undefined, studentId), [studentId]);
  const a = access.data;
  const [tab, setTab] = useState<Tab>("tests");
  const [busy, setBusy] = useState(false);

  // Which plan to look at: every test, one plan's tests (and the rank in its course), the free tests, or older plans' tests.
  const [planSel, setPlanSel] = useState<string>(ALL);
  // Lists link here already pointed: ?tab=plans opens Plan, &plan=<id> chooses that plan, &from=subscribers sets the back link.
  const [from, setFrom] = useState<string | null>(null);
  // Tests → the toggle inside: every test, the free tests only, or the plan (paid) tests only.
  const [kind, setKind] = useState<Kind>("all");
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    const t = qs.get("tab");
    // Old links with ?tab=free open Tests on the Free toggle.
    if (t === "free") {
      setTab("tests");
      setKind("free");
    } else if (t && ["tests", "marks", "rank", "plans", "parent"].includes(t)) setTab(t as Tab);
    const p = qs.get("plan");
    if (p) setPlanSel(p);
    setFrom(qs.get("from"));
  }, []);
  const selected = a?.active.find((p) => p.id === planSel) ?? null;
  const activeIds = useMemo(() => new Set((a?.active ?? []).map((p) => p.id)), [a]);
  const scoped = useMemo(
    () =>
      (tests.data ?? []).filter(
        (t) =>
          planSel === ALL ||
          (planSel === FREE ? !t.subscriptionId : planSel === OLDER ? !!t.subscriptionId && !activeIds.has(t.subscriptionId) : t.subscriptionId === planSel),
      ),
    [tests.data, planSel, activeIds],
  );
  const olderCount = (tests.data ?? []).filter((t) => t.subscriptionId && !activeIds.has(t.subscriptionId)).length;

  const rankCourse = selected ? { category: selected.category, ownerId: (selected.classId ?? selected.examId) ?? undefined } : {};
  const rank = useAsync(() => practiceService.overallRank(rankCourse, studentId), [studentId, selected?.id]);

  const done = useMemo(() => scoped.filter((t) => t.status !== "in_progress"), [scoped]);
  const marks = useMemo(() => marksOf(done), [done]);
  const me = rank.data?.me ?? null;

  const s = row.data;
  const toggleStatus = async () => {
    if (!s || busy) return;
    const next = s.status === "active" ? "suspended" : "active";
    setBusy(true);
    try {
      await adminSubscriptionService.setStudentStatus(s.id, next);
      row.setData({ ...s, status: next });
      toast.success(next === "active" ? `${s.name} activated` : `${s.name} marked inactive`);
    } catch (e) {
      toast.error("Couldn't update status", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  // Each menu button carries its number (blank while it loads).
  // `short` is the label on the phone tiles.
  const menu: { id: Tab; label: string; short?: string; icon: typeof Trophy; value?: string | null }[] = [
    { id: "tests", label: "Tests", icon: ClipboardList, value: tests.data ? String(done.length) : null },
    { id: "marks", label: "Marks", icon: PenLine, value: tests.data ? pct(marks.avg) : null },
    { id: "rank", label: "Rank", icon: Trophy, value: rank.data ? (me?.ranked && me.rank ? `#${me.rank}` : "—") : null },
    // How many plans the student has (details inside).
    { id: "plans", label: "Plan", icon: CreditCard, value: a ? String(a.active.length) : null },
    { id: "parent", label: "Parent & report", short: "Parent", icon: UsersRound },
  ];

  return (
    <RequirePermission perm="students">
      <Link
        href={from === "subscribers" ? "/dashboard/subscriptions" : "/dashboard/students"}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-navy-900"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>

      {row.loading && !s ? (
        <CardSkeleton label="Loading student…" lines={3} />
      ) : row.error ? (
        <ErrorState message={row.error.message} onRetry={row.reload} />
      ) : !s ? (
        <EmptyState title="Student not found" description="They may have been removed." />
      ) : (
        <div className="space-y-4">
          {/* Who, and the menu */}
          <Card className="p-3 sm:p-5">
            {/* Phones: avatar · name + ID · status on one line, then email · mobile · last seen in small text. */}
            <div className="flex items-start gap-3 sm:flex-wrap sm:items-center sm:gap-4">
              <Avatar name={s.name} size="lg" className="h-11 w-11 shrink-0 text-base sm:h-14 sm:w-14 sm:text-lg" />
              <div className="min-w-0 flex-1 sm:basis-40">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 break-words font-display text-lg font-bold capitalize leading-tight text-navy-900 sm:text-xl">
                  <span className="min-w-0 sm:truncate">{s.name}</span>
                  <StudentIdBadge id={s.code} className="text-[11px] sm:text-xs" />
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-navy-500 sm:mt-0.5 sm:gap-x-3 sm:text-sm">
                  <span className="inline-flex min-w-0 max-w-full items-center gap-1 [overflow-wrap:anywhere]">
                    <span className="min-w-0">{s.email.split("@")[0]}@<wbr />{s.email.split("@").slice(1).join("@")}</span>
                    {s.verified ? <CircleCheck className="hidden h-3.5 w-3.5 text-emerald-600 sm:block" aria-label="Email verified" /> : <Badge tone="warning">Unverified</Badge>}
                  </span>
                  {s.mobile && (
                    <>
                      <span className="text-navy-300 sm:hidden" aria-hidden>·</span>
                      <span className="tabular-nums">{s.mobile}</span>
                    </>
                  )}
                  <span className="text-navy-300 sm:hidden" aria-hidden>·</span>
                  <span className="sm:hidden">{`Seen ${formatRelative(s.lastActiveAt)}`}</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <span className="hidden text-xs text-navy-400 sm:inline">{`Seen ${formatRelative(s.lastActiveAt)}`}</span>
                {s.verified && <CircleCheck className="h-4 w-4 text-emerald-600 sm:hidden" aria-label="Email verified" />}
                <button type="button" onClick={() => void toggleStatus()} disabled={busy} title={s.status === "active" ? "Click to mark Inactive" : "Click to mark Active"}>
                  <Badge
                    tone={s.status === "active" ? "primary" : "danger"}
                    icon={busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
                  >
                    {s.status === "active" ? "Active" : "Inactive"}
                  </Badge>
                </button>
              </div>
            </div>

            <div className="mt-3.5 sm:mt-4 sm:flex sm:flex-wrap sm:items-center sm:gap-1.5 sm:border-t sm:border-navy-100 sm:pt-3">
              {/* Phones: a row of small tiles (label over number) that scrolls sideways. */}
              <nav
                aria-label="About this student"
                className="grid grid-cols-6 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-1.5"
              >
                {menu.map((m, idx) => {
                  const on = tab === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setTab(m.id)}
                      aria-pressed={on}
                      className={cn(
                        "flex min-w-0 flex-col items-start rounded-xl border px-2.5 py-1.5 text-left transition", idx < 3 ? "col-span-2" : "col-span-3",
                        "sm:min-w-0 sm:flex-row sm:items-center sm:gap-1.5 sm:whitespace-nowrap sm:rounded-lg sm:border-0 sm:px-3 sm:text-sm sm:font-semibold",
                        on ? "border-navy-900 bg-navy-900 text-white" : "border-navy-100 bg-white text-navy-600 hover:bg-navy-50 hover:text-navy-900 sm:bg-transparent",
                      )}
                    >
                      <m.icon className="hidden h-4 w-4 shrink-0 sm:block" />
                      <span className="whitespace-nowrap text-[11px] font-medium leading-4 sm:text-sm sm:font-semibold sm:leading-normal">
                        <span className="sm:hidden">{`${m.short ?? m.label}${m.value !== undefined ? ":" : ""}`}</span>
                        <span className="hidden sm:inline">{m.label}</span>
                      </span>
                      {m.value !== undefined ? (
                        <span
                          className={cn(
                            "whitespace-nowrap text-[15px] font-bold leading-5 tabular-nums sm:min-w-[1.5rem] sm:rounded-md sm:px-1.5 sm:text-xs sm:font-semibold sm:leading-normal",
                            on ? "sm:bg-white/15" : "text-navy-900 sm:bg-navy-50 sm:text-navy-700",
                          )}
                        >
                          {m.value ?? "…"}
                        </span>
                      ) : (
                        m.id === "parent" && (
                          <span className={cn("inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-bold leading-5 sm:hidden", !on && "text-navy-900")}>
                            <FileText className="h-3.5 w-3.5" aria-hidden />
                            Report
                          </span>
                        )
                      )}
                    </button>
                  );
                })}
              </nav>
              {/* Which plan the tests, marks, rank and plan details are for. */}
              <div className="mt-3 flex items-center gap-2 sm:ml-auto sm:mt-0">
                <div className="flex min-w-0 flex-1 items-center rounded-xl border border-navy-200 bg-white pl-3 sm:flex-none sm:gap-2 sm:border-0 sm:bg-transparent sm:pl-0">
                  <span className="shrink-0 text-[13px] font-medium text-navy-500 sm:text-xs sm:font-semibold sm:uppercase sm:tracking-[0.1em] sm:text-navy-400">
                    <span className="sm:hidden">Plan:</span>
                    <span className="hidden sm:inline">Plan</span>
                  </span>
                <SelectMenu
                  size="sm"
                  align="right"
                  value={planSel}
                  onChange={setPlanSel}
                  ariaLabel="Show for plan"
                  className="min-w-0 flex-1 sm:w-52 sm:flex-none"
                  buttonClassName="h-9 font-medium max-sm:border-0 max-sm:pl-2"
                  options={[
                    { value: ALL, label: `All plans (${tests.data?.length ?? 0} tests)` },
                    ...(a?.active ?? []).map((p) => ({
                      value: p.id,
                      label: `${p.planName} (${(tests.data ?? []).filter((t) => t.subscriptionId === p.id).length})`,
                    })),
                    { value: FREE, label: `Free tests (${(tests.data ?? []).filter((t) => !t.subscriptionId).length})` },
                    ...(olderCount > 0 ? [{ value: OLDER, label: `Older plans (${olderCount})` }] : []),
                  ]}
                />
                </div>
                <button
                  type="button"
                  onClick={() => toast.info("Plan filter", "Tests, marks, rank and plan details below are shown for the chosen plan.")}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-navy-400 hover:bg-navy-50 hover:text-navy-700 sm:hidden"
                  aria-label="What the plan filter does"
                >
                  <Info className="h-4 w-4" />
                </button>
              </div>
            </div>
          </Card>

          {tab === "tests" && <TestsSection tests={tests} list={scoped} kind={kind} onKind={setKind} free={a} />}
          {tab === "marks" && <MarksSection loading={tests.loading && !tests.data} error={tests.error?.message} done={done} />}
          {tab === "rank" && <RankSection rank={rank} />}
          {tab === "plans" && (
            <Section title="Plans" loading={access.loading && !a} error={access.error?.message}>
              {selected ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  <PlanDetails p={selected} />
                </div>
              ) : a && (a.active.length || a.pending.length) ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  {a.active.map((p) => (
                    <PlanDetails key={p.id} p={p} />
                  ))}
                  {a.pending.map((p) => (
                    <PlanDetails key={p.id} p={p} pending />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-navy-400">No plan — only the free tests.</p>
              )}
            </Section>
          )}
          {tab === "parent" && <StudentDetails studentId={studentId} parentOnly />}
        </div>
      )}
    </RequirePermission>
  );
}

/* ------------------------------------------------------------------ sections */

function Section({ title, loading, error, action, children }: { title: string; loading?: boolean; error?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 pb-2.5">
        <h2 className="font-display text-[15px] font-semibold text-navy-900">{title}</h2>
        {action}
      </div>
      {loading ? <Loader label={`Loading ${title.toLowerCase()}…`} className="py-6" /> : error ? <p className="text-sm text-danger-700">{error}</p> : children}
    </Card>
  );
}

function Figure({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="min-w-0 px-3.5 py-2.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-400">{label}</p>
      <p className="mt-0.5 font-display text-xl font-bold leading-tight tabular-nums text-navy-900 sm:text-[22px]" style={color ? { color } : undefined}>
        {value}
      </p>
    </div>
  );
}

/**
 * Every test, newest first; a row opens its test log. A toggle picks All / Free / Paid (a plan's tests),
 * and on Free the free-test allowance (used, left, which track) shows above the list.
 */
function TestsSection({
  tests,
  list,
  kind,
  onKind,
  free,
}: {
  tests: ReturnType<typeof useAsync<AttemptListItem[]>>;
  list: AttemptListItem[];
  kind: Kind;
  onKind: (k: Kind) => void;
  free: Awaited<ReturnType<typeof subscriptionService.summary>> | null;
}) {
  const counts = { all: list.length, free: list.filter((t) => !t.subscriptionId).length, paid: list.filter((t) => !!t.subscriptionId).length };
  const rows = kind === "all" ? list : list.filter((t) => (kind === "free" ? !t.subscriptionId : !!t.subscriptionId));

  return (
    <div className="space-y-2.5 sm:space-y-3">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2.5 p-2.5 sm:px-4 sm:py-3">
          <div role="tablist" aria-label="Free or paid tests" className="grid grid-cols-3 rounded-xl bg-navy-50 p-1 max-sm:w-full sm:inline-grid">
            {(["all", "free", "paid"] as const).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={kind === k}
                onClick={() => onKind(k)}
                className={cn(
                  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] font-semibold transition",
                  kind === k ? "bg-navy-900 text-white shadow-sm" : "text-navy-600 hover:text-navy-900",
                )}
              >
                {k === "all" ? "All" : k === "free" ? "Free" : "Paid"}
                <span className={cn("text-xs tabular-nums", kind === k ? "text-white/70" : "text-navy-400")}>{counts[k]}</span>
              </button>
            ))}
          </div>
        </div>
        {kind === "free" && free && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-navy-100 bg-surface/60 px-3.5 py-2.5 text-[13px] text-navy-600 sm:px-4">
            <span className="inline-flex items-center gap-1.5 font-semibold text-navy-900">
              <Gift className="h-4 w-4 text-royal-600" aria-hidden />
              {`${free.freeUsed} of ${free.freeTestLimit} free tests used`}
            </span>
            <span>{`${free.freeRemaining} left`}</span>
            <span>{free.freeTrack ? `For ${free.freeTrack === "class" ? "Class" : "Entrance"}` : "Not started"}</span>
          </div>
        )}
      </Card>

      {tests.loading && !tests.data ? (
        <CardSkeleton label="Loading tests…" lines={5} />
      ) : tests.error ? (
        <ErrorState message={tests.error.message} onRetry={tests.reload} />
      ) : !rows.length ? (
        <Card>
          <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No tests yet" description="Tests the student takes show here." className="m-4" />
        </Card>
      ) : (
        <ul className="space-y-2">
          {rows.map((t) => {
            const whenIso = t.submittedAt ?? t.startedAt;
            const ringPct =
              t.status === "in_progress"
                ? null
                : (t.percent ?? (t.maxScore > 0 ? Math.max(0, (t.score / t.maxScore) * 100) : 0));
            return (
              <li key={t.id}>
                <TestAttemptCard
                  href={`/dashboard/test-logs/${t.id}`}
                  title={t.title}
                  pct={ringPct}
                  inProgress={t.status === "in_progress"}
                  summaryText={t.status === "in_progress" ? "In progress" : `${t.score}/${t.maxScore} marks`}
                  dateIso={whenIso}
                  chips={
                    <>
                      {t.subject && <AttemptChip>{t.subject}</AttemptChip>}
                      <AttemptChip>{MODE_LABEL[modeOf(t)]}</AttemptChip>
                      <AttemptChip>{attemptTimeOf(whenIso)}</AttemptChip>
                      {t.durationSeconds > 0 && <AttemptChip>{span(t.durationSeconds)}</AttemptChip>}
                    </>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Marks overall, then by test type and by subject. */
function MarksSection({ loading, error, done }: { loading: boolean; error?: string; done: AttemptListItem[] }) {
  const total = marksOf(done);
  const groups = (key: (t: AttemptListItem) => string) =>
    [...done.reduce((m, t) => m.set(key(t), [...(m.get(key(t)) ?? []), t]), new Map<string, AttemptListItem[]>())]
      .map(([name, list]) => ({ name, ...marksOf(list) }))
      .sort((x, y) => y.tests - x.tests);

  return (
    <Section title="Marks" loading={loading} error={error}>
      {total.avg == null ? (
        <p className="text-sm text-navy-400">No marks yet — the student hasn’t finished a test.</p>
      ) : (
        <div className="space-y-3.5">
          <div className="grid grid-cols-2 divide-navy-100 overflow-hidden rounded-xl border border-navy-100 bg-surface/60 sm:grid-cols-4 sm:divide-x [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:sm:border-t-0 [&>*:nth-child(even)]:border-l [&>*:nth-child(even)]:sm:border-l">
            <Figure label="Average" value={pct(total.avg)} color={scoreColor(total.avg, 100)} />
            <Figure label="Marks" value={`${total.obtained} / ${total.max}`} />
            <Figure label="Accuracy" value={`${(total.accuracy ?? 0).toFixed(0)}%`} />
            <Figure label="Tests" value={String(total.tests)} />
          </div>
          <div className="grid gap-3.5 lg:grid-cols-2">
            <MarksTable title="By test type" rows={groups((t) => MODE_LABEL[modeOf(t)])} />
            <MarksTable title="By subject" rows={groups((t) => t.subject)} />
          </div>
        </div>
      )}
    </Section>
  );
}

function MarksTable({ title, rows }: { title: string; rows: ({ name: string } & ReturnType<typeof marksOf>)[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-navy-100 bg-white">
      <div className="grid grid-cols-[minmax(0,1fr)_4.25rem_4.75rem_3.75rem] items-center gap-2 border-b border-navy-100 bg-surface/70 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-navy-400">
        <span>{title}</span>
        <span className="text-right">Tests</span>
        <span className="text-right">Score</span>
        <span className="text-right">Avg</span>
      </div>
      <div className="divide-y divide-navy-100">
        {rows.map((r) => (
          <div key={r.name} className="grid grid-cols-[minmax(0,1fr)_4.25rem_4.75rem_3.75rem] items-center gap-2 px-3.5 py-2 text-sm">
            <span className="truncate font-medium text-navy-800" title={r.name}>
              {r.name}
            </span>
            <span className="whitespace-nowrap text-right text-xs tabular-nums text-navy-500">
              {`${r.tests} test${r.tests === 1 ? "" : "s"}`}
            </span>
            <span className="whitespace-nowrap text-right text-[13px] tabular-nums text-navy-700">
              {`${r.obtained}/${r.max}`}
            </span>
            <span className="whitespace-nowrap text-right text-[13px] font-bold tabular-nums" style={{ color: scoreColor(r.avg ?? 0, 100) }}>
              {pct(r.avg)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Rank in the badge group of the student's course, and the Easy practice of each subject it needs. */
function RankSection({ rank }: { rank: ReturnType<typeof useAsync<Awaited<ReturnType<typeof practiceService.overallRank>>>> }) {
  const d = rank.data;
  const me = d?.me ?? null;
  const course = d?.selected?.name ?? null;
  return (
    <Section title={course ? `Rank · ${course}` : "Rank"} loading={rank.loading && !d} error={rank.error?.message}>
      {!me ? (
        <p className="text-sm text-navy-400">The student hasn’t chosen a course yet.</p>
      ) : (
        <div className="space-y-3.5">
          {me.ranked && me.rank ? (
            <div className={cn("grid grid-cols-2 divide-navy-100 overflow-hidden rounded-xl border border-navy-100 bg-surface/60 sm:divide-x [&>*:nth-child(even)]:border-l [&>*:nth-child(even)]:sm:border-l", d?.group?.label ? "sm:grid-cols-4 [&>*:nth-child(n+3)]:border-t [&>*:nth-child(n+3)]:sm:border-t-0" : "sm:grid-cols-3 [&>*:nth-child(3)]:col-span-2 [&>*:nth-child(3)]:border-t [&>*:nth-child(3)]:sm:col-span-1 [&>*:nth-child(3)]:sm:border-t-0")}>
              <Figure label="Rank" value={`#${me.rank} of ${d?.totalRanked ?? 0}`} />
              {d?.group?.label && <Figure label="Group" value={d.group.label} />}
              <Figure label="Points" value={String(me.points)} />
              <Figure label="Practice %" value={pct(me.percentage)} />
            </div>
          ) : (
            <p className="text-sm text-navy-600">
              <span className="font-semibold text-navy-900">Not ranked yet.</span>{" "}
              {me.reason === "no_subjects"
                ? "This course has no ranking yet."
                : `Ranked after the Easy practice test of every subject — done ${me.completedSubjects} of ${me.requiredSubjects}.`}
            </p>
          )}
          {/* Only until ranked: what is left of the Easy practice. Once ranked, the next level is picked from the marks on its own. */}
          {!me.ranked && me.progress.length > 0 && (
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-400">Practice tests left for the rank</p>
              <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                {me.progress.map((p) => (
                  <li key={p.subjectId} className="flex items-center justify-between gap-2 border-b border-navy-100/70 py-1.5 text-sm">
                    <span className="flex min-w-0 items-center gap-1.5 text-navy-700">
                      {p.completed ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <span className="h-4 w-4 shrink-0 rounded-full border-2 border-navy-200" />}
                      <span className="truncate">{p.name}</span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-navy-500">{p.best == null ? "Not taken" : `Best ${pct(p.best)}`}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** One plan in full: course, money, tests used / left, dates, how it was paid, and what it includes. */
function PlanDetails({ p, pending = false }: { p: Subscription; pending?: boolean }) {
  const total = p.testCount ?? (p.testsLeft == null ? null : p.testsUsed + p.testsLeft);
  const used = total ? Math.min(100, (p.testsUsed / total) * 100) : 0;
  const rows: [string, string | null][] = [
    ["For", p.category === "class" ? "Class" : "Entrance exam"],
    [pending ? "Price" : "Paid", p.amount ? `${rupees(p.amount)}${p.listPrice && p.listPrice > p.amount ? ` (was ${rupees(p.listPrice)})` : ""}` : "Free"],
    ["Coupon", p.couponCode ?? null],
    ["Payment", pending ? null : p.paidOnline ? `Online${p.paymentId ? ` · ${p.paymentId}` : ""}` : "Approved by admin"],
    ["Paid on", p.paidAt ? day(p.paidAt) : null],
    ["Starts", p.startsAt ? day(p.startsAt) : null],
    ["Ends", pending ? null : p.endsAt ? day(p.endsAt) : "No end date"],
    ["Requested", day(p.createdAt)],
    ["Note", p.note],
  ];
  return (
    <div className="rounded-xl border border-navy-100 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold text-navy-900">{p.planName}</p>
        {pending ? (
          <Badge tone="warning">{p.awaiting === "payment" ? "Payment pending" : "Waiting for approval"}</Badge>
        ) : (
          <Badge tone="success">Active</Badge>
        )}
      </div>

      {!pending && (
        <div className="mt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-navy-500">Tests</span>
            <span className="font-semibold tabular-nums text-navy-800">{total == null ? `${p.testsUsed} used · unlimited` : `${p.testsUsed} used · ${p.testsLeft ?? 0} of ${total} left`}</span>
          </div>
          {total != null && (
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-navy-100">
              <div className="h-full rounded-full bg-royal-600" style={{ width: `${used}%` }} />
            </div>
          )}
        </div>
      )}

      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-navy-500">{k}</dt>
              <dd className="truncate text-right font-medium text-navy-800" title={v ?? undefined}>
                {v}
              </dd>
            </div>
          ))}
      </dl>

      {p.features.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-navy-100 pt-3 text-xs text-navy-600">
          {p.features.map((f) => (
            <li key={f} className="flex gap-1.5">
              <CheckCircle2 className="mt-px h-3.5 w-3.5 shrink-0 text-emerald-600" />
              {f}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}