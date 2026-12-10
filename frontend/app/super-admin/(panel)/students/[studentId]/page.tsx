"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, CheckCircle2, CircleCheck, ClipboardList, CreditCard, Gift, Loader2, PenLine, Trophy, UsersRound } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { adminSubscriptionService, subscriptionService } from "@/services/subscription.service";
import { testService } from "@/services/test.service";
import { practiceService } from "@/services/extras.service";
import { useToast } from "@/contexts/ToastContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable, selectSm } from "@/components/admin/DataTable";
import { StudentDetails } from "@/components/admin/StudentDetailsPanel";
import { StudentActions } from "@/components/admin/StudentActions";
import { MODE_LABEL } from "@/components/performance/DetailedReport";
import { Avatar } from "@/components/common/Avatar";
import { Badge } from "@/components/common/Badge";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { formatDate, formatRelative } from "@/utils/format";
import { scoreColor } from "@/utils/scoreColor";
import { cn } from "@/utils/cn";
import type { AttemptListItem } from "@/types/test";
import type { Subscription } from "@/types/subscription";

/*
 * Admin → Students → a student: only what the admin needs. A menu under the student's name — Tests,
 * Marks, Rank, Free tests, Plans, Parent — each button with its number, opening its details below.
 * Tests, rank and free tests come from the student's own API, read as that student (read-only,
 * `viewAs`; see ViewAsStudent on the API).
 */

type Mode = keyof typeof MODE_LABEL;
type Tab = "tests" | "marks" | "rank" | "free" | "plans" | "parent";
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
  const { studentId } = useParams<{ studentId: string }>();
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
  const menu: { id: Tab; label: string; icon: typeof Trophy; value?: string | null }[] = [
    { id: "tests", label: "Tests", icon: ClipboardList, value: tests.data ? String(done.length) : null },
    { id: "marks", label: "Marks", icon: PenLine, value: tests.data ? pct(marks.avg) : null },
    { id: "rank", label: "Rank", icon: Trophy, value: rank.data ? (me?.ranked && me.rank ? `#${me.rank}` : "—") : null },
    { id: "free", label: "Free tests", icon: Gift, value: a ? `${a.freeUsed}/${a.freeTestLimit}` : null },
    // How many plans the student has (details inside).
    { id: "plans", label: "Plan", icon: CreditCard, value: a ? String(a.active.length) : null },
    { id: "parent", label: "Parent & report", icon: UsersRound },
  ];

  return (
    <RequirePermission perm="students">
      <Link href="/super-admin/students" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" /> All students
      </Link>

      {row.loading && !s ? (
        <CardSkeleton lines={3} />
      ) : row.error ? (
        <ErrorState message={row.error.message} onRetry={row.reload} />
      ) : !s ? (
        <EmptyState title="Student not found" description="They may have been removed." />
      ) : (
        <div className="space-y-5">
          {/* Who, and the menu */}
          <Card className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-4">
              <Avatar name={s.name} size="lg" className="h-14 w-14 text-lg" />
              <div className="min-w-0 flex-1 basis-40">
                <p className="break-words font-display text-xl font-bold capitalize text-navy-900 sm:truncate">{s.name}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-navy-500">
                  <span className="inline-flex min-w-0 max-w-full items-center gap-1 [overflow-wrap:anywhere]">
                    <span className="min-w-0">{s.email.split("@")[0]}@<wbr />{s.email.split("@").slice(1).join("@")}</span>
                    {s.verified ? <CircleCheck className="h-3.5 w-3.5 text-emerald-600" aria-label="Email verified" /> : <Badge tone="warning">Unverified</Badge>}
                  </span>
                  {s.mobile && <span className="tabular-nums">{s.mobile}</span>}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-navy-400">{`Seen ${formatRelative(s.lastActiveAt)}`}</span>
                <button type="button" onClick={() => void toggleStatus()} disabled={busy} title={s.status === "active" ? "Click to mark Inactive" : "Click to mark Active"}>
                  <Badge tone={s.status === "active" ? "primary" : "danger"} icon={busy ? <Loader2 className="h-3 w-3 animate-spin" /> : undefined}>
                    {s.status === "active" ? "Active" : "Inactive"}
                  </Badge>
                </button>
              </div>
            </div>

            <nav aria-label="About this student" className="-mx-1 mt-4 grid grid-cols-2 gap-1.5 border-t border-navy-100 px-1 pt-3 sm:flex sm:flex-wrap sm:items-center">
              {menu.map((m) => {
                const on = tab === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTab(m.id)}
                    aria-pressed={on}
                    className={cn(
                      "inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-semibold transition sm:px-3",
                      on ? "bg-navy-900 text-white" : "text-navy-600 hover:bg-navy-50 hover:text-navy-900",
                    )}
                  >
                    <m.icon className="h-4 w-4 shrink-0 max-[399px]:hidden" />
                    {m.label}
                    {m.value !== undefined && (
                      <span className={cn("min-w-[1.5rem] rounded-md px-1.5 text-xs tabular-nums", on ? "bg-white/15" : "bg-navy-50 text-navy-700")}>
                        {m.value ?? "…"}
                      </span>
                    )}
                  </button>
                );
              })}
              {/* Which plan the tests, marks, rank and plan details are for. */}
              <label className="col-span-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-navy-400 sm:ml-auto">
                Plan
                <select value={planSel} onChange={(e) => setPlanSel(e.target.value)} className={cn(selectSm, "h-9 normal-case tracking-normal")} aria-label="Show for plan">
                  <option value={ALL}>{`All plans (${tests.data?.length ?? 0} tests)`}</option>
                  {(a?.active ?? []).map((p) => (
                    <option key={p.id} value={p.id}>{`${p.planName} (${(tests.data ?? []).filter((t) => t.subscriptionId === p.id).length})`}</option>
                  ))}
                  <option value={FREE}>{`Free tests (${(tests.data ?? []).filter((t) => !t.subscriptionId).length})`}</option>
                  {olderCount > 0 && <option value={OLDER}>{`Older plans (${olderCount})`}</option>}
                </select>
              </label>
            </nav>
          </Card>

          {tab === "tests" && <TestsSection tests={tests} list={scoped} done={done} />}
          {tab === "marks" && <MarksSection loading={tests.loading && !tests.data} error={tests.error?.message} done={done} />}
          {tab === "rank" && <RankSection rank={rank} />}
          {tab === "free" && (
            <Section title="Free tests" loading={access.loading && !a} error={access.error?.message}>
              {a && (
                <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
                  <Figure label="Used" value={`${a.freeUsed} / ${a.freeTestLimit}`} />
                  <Figure label="Left" value={String(a.freeRemaining)} />
                  <Figure label="For" value={a.freeTrack ? (a.freeTrack === "class" ? "Class" : "Entrance") : "Not started"} />
                </div>
              )}
            </Section>
          )}
          {tab === "plans" && (
            <Section
              title="Plans"
              loading={access.loading && !a}
              error={access.error?.message}
              action={
                <span className="flex items-center gap-2 text-sm text-navy-500">
                  Give or change a plan
                  <StudentActions
                    student={s}
                    onChanged={() => {
                      row.reload();
                      access.reload();
                    }}
                  />
                </span>
              }
            >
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
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-[15px] font-semibold text-navy-900">{title}</h2>
        {action}
      </div>
      {loading ? <div className="h-16 animate-pulse rounded-xl bg-navy-50" /> : error ? <p className="text-sm text-danger-700">{error}</p> : children}
    </Card>
  );
}

function Figure({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-400">{label}</p>
      <p className="font-display text-2xl font-bold tabular-nums text-navy-900" style={color ? { color } : undefined}>
        {value}
      </p>
    </div>
  );
}

/** Every test (type filter), newest first; a row opens its test log. */
function TestsSection({ tests, list, done }: { tests: ReturnType<typeof useAsync<AttemptListItem[]>>; list: AttemptListItem[]; done: AttemptListItem[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode | "all">("all");
  const byMode = useMemo(() => {
    const counts = new Map<Mode, number>();
    for (const t of done) counts.set(modeOf(t), (counts.get(modeOf(t)) ?? 0) + 1);
    return [...counts].sort((x, y) => y[1] - x[1]);
  }, [done]);
  const all = list;
  const rows = mode === "all" ? all : all.filter((t) => modeOf(t) === mode);
  const inProgress = all.length - done.length;

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 p-4">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {byMode.map(([m, n]) => (
            <span key={m} className="rounded-md bg-navy-50 px-2 py-0.5 font-semibold text-navy-600">{`${MODE_LABEL[m]} ${n}`}</span>
          ))}
          {inProgress > 0 && <span className="rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">{`In progress ${inProgress}`}</span>}
        </div>
        <select value={mode} onChange={(e) => setMode(e.target.value as Mode | "all")} className={selectSm} aria-label="Test type">
          <option value="all">{`All types (${all.length})`}</option>
          {byMode.map(([m, n]) => (
            <option key={m} value={m}>{`${MODE_LABEL[m]} (${n})`}</option>
          ))}
        </select>
      </div>
      {tests.loading && !tests.data ? (
        <CardSkeleton lines={5} className="border-0 shadow-none" />
      ) : tests.error ? (
        <div className="p-4">
          <ErrorState message={tests.error.message} onRetry={tests.reload} />
        </div>
      ) : (
        <DataTable
          dense
          rows={rows}
          rowKey={(t) => t.id}
          onRowClick={(t) => router.push(`/super-admin/test-logs/${t.id}`)}
          empty={<EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No tests yet" description="Tests the student takes show here." className="m-4" />}
          columns={[
            {
              key: "test",
              header: "Test",
              cell: (t) => (
                <div className="max-w-[320px] leading-tight">
                  <p className="line-clamp-2 break-words font-medium text-navy-900" title={t.title}>{t.title}</p>
                  <p className="mt-0.5 truncate text-xs text-navy-500">{t.subject}</p>
                </div>
              ),
            },
            { key: "type", header: "Type", cell: (t) => <span className="whitespace-nowrap text-xs font-semibold text-navy-600">{MODE_LABEL[modeOf(t)]}</span> },
            { key: "date", header: "Date", cell: (t) => <span className="whitespace-nowrap text-xs text-navy-500">{day(t.submittedAt ?? t.startedAt)}</span> },
            {
              key: "marks",
              header: "Marks",
              align: "right",
              cell: (t) =>
                t.status === "in_progress" ? (
                  <Badge tone="neutral">In progress</Badge>
                ) : (
                  <span className="whitespace-nowrap">
                    <span className="font-semibold text-navy-900">{`${t.score}/${t.maxScore}`}</span>
                    <span className="ml-1.5 text-xs font-semibold" style={{ color: scoreColor(t.percent ?? 0, 100) }}>{pct(t.percent ?? 0)}</span>
                  </span>
                ),
            },
          ]}
        />
      )}
    </Card>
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
        <div className="space-y-5">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
            <Figure label="Average" value={pct(total.avg)} color={scoreColor(total.avg, 100)} />
            <Figure label="Marks" value={`${total.obtained} / ${total.max}`} />
            <Figure label="Accuracy" value={`${(total.accuracy ?? 0).toFixed(0)}%`} />
            <Figure label="Tests" value={String(total.tests)} />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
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
    <div>
      <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-400">{title}</p>
      <table className="w-full text-sm">
        <tbody className="divide-y divide-navy-100">
          {rows.map((r) => (
            <tr key={r.name}>
              <td className="py-1.5 pr-2 text-navy-700">{r.name}</td>
              <td className="whitespace-nowrap py-1.5 pr-3 text-right text-xs text-navy-400">{`${r.tests} test${r.tests === 1 ? "" : "s"}`}</td>
              <td className="whitespace-nowrap py-1.5 pr-3 text-right tabular-nums text-navy-600">{`${r.obtained}/${r.max}`}</td>
              <td className="w-16 whitespace-nowrap py-1.5 text-right font-semibold tabular-nums" style={{ color: scoreColor(r.avg ?? 0, 100) }}>
                {pct(r.avg)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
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
        <div className="space-y-5">
          {me.ranked && me.rank ? (
            <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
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