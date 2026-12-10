"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Crown,
  FileText,
  GraduationCap,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminSubscriptionService, inr } from "@/services/subscription.service";
import { catalogService } from "@/services/catalog.service";
import type { AdminSubscription, Plan, PlanCategory, PlanInput, PlanMeta, PlanResetPreview, SubscriptionStatus } from "@/types/subscription";
import { PlanResetDialog } from "@/components/admin/PlanResetDialog";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable, SearchInput, selectSm } from "@/components/admin/DataTable";
import { StatusToggleButton } from "@/components/admin/StatusToggleButton";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Avatar } from "@/components/common/Avatar";
import { Button } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useAuth } from "@/contexts/AuthContext";
import { can } from "@/utils/rbac";
import { formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

const STATUS_BADGE: Record<SubscriptionStatus, { tone: "warning" | "success" | "neutral" | "danger"; label: string }> = {
  pending: { tone: "warning", label: "Pending" },
  used_up: { tone: "neutral", label: "Used up" },
  active: { tone: "success", label: "Active" },
  expired: { tone: "neutral", label: "Expired" },
  rejected: { tone: "danger", label: "Rejected" },
  cancelled: { tone: "neutral", label: "Cancelled" },
  refunded: { tone: "danger", label: "Refunded" },
};

type ViewTab = "subscribers" | "plans";

interface SubscriberGroup {
  key: string;
  student: AdminSubscription["student"];
  items: AdminSubscription[];
}

const STATUS_PRIORITY: SubscriptionStatus[] = ["active", "pending", "used_up", "expired", "cancelled", "rejected", "refunded"];

function groupStatus(items: AdminSubscription[]): SubscriptionStatus {
  for (const s of STATUS_PRIORITY) {
    if (items.some((it) => it.status === s)) return s;
  }
  return items[0]?.status ?? "active";
}

function summarizeTestsLeft(items: AdminSubscription[]): string {
  const countable = items.filter((it) => it.status !== "pending" && it.status !== "rejected");
  if (!countable.length) return "—";
  if (countable.some((it) => it.testsLeft === null)) return "Unlimited";
  const left = countable.reduce((sum, it) => sum + (it.testsLeft ?? 0), 0);
  const total = countable.reduce((sum, it) => sum + (it.testCount ?? 0), 0);
  return `${left} of ${total}`;
}

export default function SubscriptionsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  // One page for two sidebar items (Payments → Plans, Payments → Subscribers): the address decides which section shows.
  const onPlansRoute = usePathname().endsWith("/plans");
  const activeTab: ViewTab = onPlansRoute ? "plans" : "subscribers";
  // Plans and Subscribers are separate sections in a member's access. The subscriber list is needed on
  // Subscribers, and on Plans only for each card's student count, so it loads there only for whoever may see it.
  const { user } = useAuth();
  const seesSubscribers = can(user, "subscriptions");
  const subs = useAsync(() => adminSubscriptionService.list("all"), [], !onPlansRoute || seesSubscribers);
  const data = subs.data;
  const plans = useAsync(() => adminSubscriptionService.plans(), []);
  // What the page waits for and reports: the plans on Plans, the subscribers on Subscribers.
  const main = onPlansRoute ? plans : subs;
  const { loading, error, reload } = main;
  const meta = useAsync(() => adminSubscriptionService.meta(), [], onPlansRoute);

  const [q, setQ] = useState("");
  // Only active plans are listed; narrow them to classes or entrance exams, then to one class / exam.
  const [track, setTrack] = useState<"all" | PlanCategory>("all");
  const [course, setCourse] = useState("");
  // Set from a plan card's student count (?plan=): only that plan's students.
  const [planFilter, setPlanFilter] = useState("");

  // A plan card links here with ?track=&course=&plan= so the list opens already filtered.
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search);
    const t = qs.get("track");
    if (t === "class" || t === "entrance") {
      setTrack(t);
      setCourse(qs.get("course") ?? "");
    }
    setPlanFilter(qs.get("plan") ?? "");
  }, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [planDialog, setPlanDialog] = useState<{ plan?: Plan } | null>(null);
  const [resetting, setResetting] = useState(false);
  const [checkingReset, setCheckingReset] = useState(false);
  const [resetPreview, setResetPreview] = useState<PlanResetPreview | null>(null);

  /** The classes or exams of the chosen track, named from the plans (one option per course, classes by level). */
  const courseOptions = useMemo(() => {
    if (track === "all") return [];
    const seen = new Map<string, { id: string; name: string; order: number }>();
    for (const p of plans.data ?? []) {
      const id = p.category === "class" ? p.classId : p.examId;
      if (p.category !== track || !id || seen.has(id)) continue;
      seen.set(id, { id, name: p.scopeName ?? p.name, order: p.classLevel ?? 0 });
    }
    return [...seen.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }, [plans.data, track]);

  // Active plans that match the filters, grouped by student so 2 subscribers = 2 top-level rows.
  const rows = useMemo<SubscriberGroup[]>(() => {
    const t = q.trim().toLowerCase();
    const filtered = (data?.subscriptions ?? []).filter(
      (s) =>
        s.status === "active" &&
        (track === "all" || s.category === track) &&
        (!course || (s.category === "class" ? s.classId : s.examId) === course) &&
        (!planFilter || s.planId === planFilter) &&
        (!t || (s.student.name ?? "").toLowerCase().includes(t) || (s.student.email ?? "").toLowerCase().includes(t))
    );
    const byStudent = new Map<string, SubscriberGroup>();
    for (const s of filtered) {
      const key = s.student.id || s.student.email || s.id;
      const group = byStudent.get(key);
      if (group) group.items.push(s);
      else byStudent.set(key, { key, student: s.student, items: [s] });
    }
    return Array.from(byStudent.values());
  }, [data, q, track, course, planFilter]);

  /** Students with an active subscription to each plan (a student counted once per plan). */
  const studentsByPlan = useMemo(() => {
    const sets = new Map<string, Set<string>>();
    for (const s of data?.subscriptions ?? []) {
      if (s.status !== "active" || !s.planId) continue;
      const set = sets.get(s.planId) ?? new Set<string>();
      set.add(s.student.id || s.student.email || s.id);
      sets.set(s.planId, set);
    }
    return new Map([...sets].map(([id, set]) => [id, set.size]));
  }, [data]);
  const filteredPlanName = planFilter ? (plans.data?.find((p) => p.id === planFilter)?.name ?? "This plan") : null;

  const toggleGroup = (key: string) => setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  const pending = (data?.subscriptions ?? []).filter((s) => s.status === "pending");

  const act = async (s: AdminSubscription, action: "approve" | "reject") => {
    const ask = {
      approve: {
        title: `Approve ${s.student.name}'s ${s.planName} plan?`,
        message: `Confirm you have received ${inr(s.amount)}. The ${s.planName} package (${s.testCount ? `${s.testCount} tests` : "unlimited tests"} + notes) unlocks.`,
        confirmLabel: "Approve",
        tone: "primary" as const,
      },
      reject: {
        title: `Reject this request?`,
        message: `${s.student.name}'s request for ${s.planName} will be rejected.`,
        confirmLabel: "Reject",
        tone: "danger" as const,
      },
    }[action];
    if (!(await confirm(ask))) return;
    setBusy(`${action}-${s.id}`);
    try {
      await adminSubscriptionService[action](s.id);
      toast.success(action === "approve" ? `${s.student.name}'s ${s.planName} plan is active` : "Request rejected");
      reload();
    } catch (e) {
      toast.error("Action failed", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };


  /** "Reset": first show what would change (or that the plans are already on default), then reset on confirm. */
  const openReset = async () => {
    setCheckingReset(true);
    try {
      setResetPreview(await adminSubscriptionService.resetPreview());
    } catch (e) {
      toast.error("Couldn't check the plans", e instanceof Error ? e.message : undefined);
    } finally {
      setCheckingReset(false);
    }
  };

  const handleResetDefaults = async () => {
    setResetting(true);
    try {
      const res = await adminSubscriptionService.resetDefaults();
      plans.setData(res.plans);
      setResetPreview(null);
      toast.success("Plans reset to default");
    } catch (e) {
      toast.error("Reset failed", e instanceof Error ? e.message : undefined);
    } finally {
      setResetting(false);
    }
  };

  return (
    <RequirePermission perm={onPlansRoute ? "plans" : "subscriptions"}>
      <PageHeader
        title={onPlansRoute ? "Plans" : "Subscribers"}
        description={onPlansRoute ? `${plans.data?.length ?? 0} plans. Each card: price, discount, test count and features. Add, edit, turn on/off or delete a plan.` : "Students with a plan, and plan requests waiting for approval."}
        action={
          onPlansRoute && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              loading={checkingReset}
              onClick={openReset}
              title="Put every plan's price, tests and features back to the default"
            >
              Reset
            </Button>
            <Button size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setPlanDialog({})}>
              Add Course Plan
            </Button>
          </div>
          )
        }
      />

      {loading && !main.data ? (
        <CardSkeleton lines={4} />
      ) : error || !main.data ? (
        <ErrorState message={error?.message ?? (onPlansRoute ? "Couldn't load the plans." : "Couldn't load subscriptions.")} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          {/* TAB 1: SUBSCRIBERS */}
          {activeTab === "subscribers" && (
            <div className="space-y-6">
              {/* Requests waiting for approval */}
              {pending.length > 0 && (
                <Card>
                  <CardHeader
                    title="Waiting for payment approval"
                    subtitle="Approve once payment is received. The package unlocks instantly for the student."
                  />
                  <CardBody>
                    <ul className="divide-y divide-navy-100">
                      {pending.map((s) => (
                        <li key={s.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <Avatar name={s.student.name ?? "?"} size="sm" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-navy-900">{s.student.name}</p>
                              <p className="truncate text-xs text-navy-500">
                                {s.student.email} · {s.student.mobile}
                              </p>
                            </div>
                          </div>
                          <div className="text-sm sm:text-right">
                            <p className="font-semibold text-navy-900">
                              {s.planName} · {inr(s.amount)}
                            </p>
                            <p className="text-xs text-navy-400">
                              {s.testCount ? `${s.testCount} tests` : "Unlimited"} · requested {formatRelative(s.createdAt)}
                            </p>
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" leftIcon={<Check className="h-3.5 w-3.5" />} loading={busy === `approve-${s.id}`} disabled={!!busy} onClick={() => void act(s, "approve")}>
                              Approve
                            </Button>
                            <Button size="sm" variant="outline" leftIcon={<X className="h-3.5 w-3.5" />} loading={busy === `reject-${s.id}`} disabled={!!busy} onClick={() => void act(s, "reject")}>
                              Reject
                            </Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </CardBody>
                </Card>
              )}

              {/* All subscriptions */}
              <Card>
                <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center">
                  <SearchInput value={q} onChange={setQ} placeholder="Search student by name or email" />
                  <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
                    <select
                      value={track}
                      onChange={(e) => {
                        setTrack(e.target.value as typeof track);
                        setCourse("");
                        setPlanFilter("");
                      }}
                      className={selectSm}
                      aria-label="Class or entrance"
                    >
                      <option value="all">Class & Entrance</option>
                      <option value="class">Class</option>
                      <option value="entrance">Entrance</option>
                    </select>
                    {/* The second list appears once Class or Entrance is chosen. */}
                    {track !== "all" && (
                      <select
                        value={course}
                        onChange={(e) => {
                          setCourse(e.target.value);
                          setPlanFilter("");
                        }}
                        className={selectSm} aria-label={track === "class" ? "Class" : "Entrance exam"}>
                        <option value="">{track === "class" ? "All classes" : "All entrance exams"}</option>
                        {courseOptions.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    )}
                    {filteredPlanName && (
                      <span className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-navy-200 bg-white pl-3 pr-1.5 text-sm font-semibold text-navy-800">
                        Plan: {filteredPlanName}
                        <button type="button" onClick={() => setPlanFilter("")} className="grid h-7 w-7 place-items-center rounded-lg text-navy-400 hover:bg-navy-100 hover:text-navy-900" aria-label="Show every plan">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    )}
                    <span className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-royal-50 px-3 text-sm font-semibold text-royal-700" title="Students with an active plan that matches the filters">
                      <Crown className="h-4 w-4" />
                      {rows.length} {rows.length === 1 ? "subscriber" : "subscribers"}
                    </span>
                  </div>
                </div>
                <DataTable
                  rows={rows}
                  rowKey={(g) => g.key}
                  pageSize={10}
                  isRowClickable={(g) => g.items.length > 1}
                  onRowClick={(g) => toggleGroup(g.key)}
                  empty={<EmptyState icon={<Crown className="h-5 w-5" />} title={track === "all" && !q ? "No active subscribers yet" : "No subscribers match"} description={track === "all" && !q ? "Students appear here once their plan is active." : "Try another class, exam or search."} />}
                  renderExpanded={(g) =>
                    g.items.length > 1 && expanded[g.key] ? (
                      <div className="border-t border-navy-100/80 px-5 py-3">
                        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-navy-400">
                          {g.items.length} courses for {g.student.name}
                        </p>
                        <div className="divide-y divide-navy-100 rounded-xl border border-navy-100 bg-white">
                          {g.items.map((item) => {
                            const b = STATUS_BADGE[item.status] ?? { tone: "neutral" as const, label: String(item.status).replace(/_/g, " ") };
                            return (
                              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs sm:flex-nowrap">
                                <div className="min-w-0 flex-1">
                                  <p className="font-semibold text-navy-900">
                                    {item.planName} · {inr(item.amount)}
                                    {item.couponCode && <span className="ml-1.5 text-royal-700">({item.couponCode})</span>}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-navy-400">
                                    {formatRelative(item.createdAt)}
                                    {item.refundAmount != null && <span className="ml-2 font-medium text-danger-600">· Refunded {inr(item.refundAmount)}</span>}
                                  </p>
                                </div>
                                <div className="w-24 text-navy-700 tabular-nums">
                                  {item.status === "pending" || item.status === "rejected" ? "—" : item.testsLeft === null ? "Unlimited" : `${item.testsLeft} of ${item.testCount}`}
                                </div>
                                <div className="w-24">
                                  <Badge tone={b.tone}>{b.label}</Badge>
                                </div>
                                <div className="flex min-w-[110px] justify-end gap-3">
                                  {item.status === "pending" && (
                                    <>
                                      <button className="font-semibold text-primary-700 hover:underline disabled:opacity-50" disabled={!!busy} onClick={() => void act(item, "approve")}>
                                        Approve
                                      </button>
                                      <button className="font-semibold text-danger-600 hover:underline disabled:opacity-50" disabled={!!busy} onClick={() => void act(item, "reject")}>
                                        Reject
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : null
                  }
                  columns={[
                    {
                      key: "student",
                      header: "Student",
                      cell: (g) => (
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 font-medium text-navy-900">
                            <span className="truncate">{g.student.name}</span>
                            {g.items.length > 1 && (
                              <ChevronDown
                                className={cn(
                                  "h-4 w-4 shrink-0 text-navy-500 transition-transform",
                                  expanded[g.key] && "rotate-180 text-primary-700",
                                )}
                                aria-hidden
                              />
                            )}
                          </p>
                          <p className="truncate text-xs text-navy-500">{g.student.email}</p>
                        </div>
                      ),
                    },
                    {
                      key: "plan",
                      header: "Plan & Price",
                      cell: (g) => {
                        if (g.items.length === 1) {
                          const r = g.items[0];
                          return (
                            <span>
                              {r.planName} · {inr(r.amount)}
                              {r.couponCode && <span className="ml-1 text-xs text-royal-700">({r.couponCode})</span>}
                              {r.refundAmount != null && <span className="block text-xs text-danger-600">Refunded {inr(r.refundAmount)}</span>}
                            </span>
                          );
                        }
                        const totalAmount = g.items.reduce((sum, it) => sum + (it.amount ?? 0), 0);
                        // The same plan bought again is listed once, e.g. "Class 2 Intermediate ×3".
                        const counts = new Map<string, number>();
                        for (const it of g.items) counts.set(it.planName, (counts.get(it.planName) ?? 0) + 1);
                        const names = [...counts].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)).join(", ");
                        return (
                          // A fixed width: a long course list is cut with "…" instead of stretching the table sideways.
                          <div className="min-w-0 md:w-[min(320px,40vw)] md:min-w-[200px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center rounded-full bg-royal-50 px-2 py-0.5 text-xs font-semibold text-royal-700">
                                {g.items.length} courses
                              </span>
                              <span className="font-medium text-navy-900 tabular-nums">· {inr(totalAmount)}</span>
                            </div>
                            <p className="mt-0.5 line-clamp-2 break-words text-xs text-navy-500" title={names}>
                              {names}
                            </p>
                          </div>
                        );
                      },
                    },
                    {
                      key: "period",
                      header: "Tests Left",
                      cell: (g) => {
                        if (g.items.length === 1) {
                          const r = g.items[0];
                          return r.status === "pending" || r.status === "rejected" ? "—" : r.testsLeft === null ? "Unlimited" : `${r.testsLeft} of ${r.testCount}`;
                        }
                        return summarizeTestsLeft(g.items);
                      },
                    },
                    {
                      key: "status",
                      header: "Status",
                      cell: (g) => {
                        const status = g.items.length === 1 ? g.items[0].status : groupStatus(g.items);
                        // A status the page doesn't know (e.g. edited by hand in the database) shows as-is instead of crashing.
                        const b = STATUS_BADGE[status] ?? { tone: "neutral" as const, label: String(status).replace(/_/g, " ") };
                        return <Badge tone={b.tone}>{b.label}</Badge>;
                      },
                    },
                    {
                      key: "x",
                      header: "",
                      align: "right",
                      // On phones the toggle sits under the card, so the name and email keep the full width.
                      mobile: "footer",
                      cell: (g) => {
                        if (g.items.length > 1) {
                          const isOpen = !!expanded[g.key];
                          return (
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleGroup(g.key);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-royal-700 hover:underline"
                            >
                              {isOpen ? "Hide courses" : `View ${g.items.length} courses`}
                            </button>
                          );
                        }
                        // No refund or cancel from this list: a single plan has no actions here.
                        return null;
                      },
                    },
                  ]}
                />
              </Card>
            </div>
          )}

          {/* TAB 2: COURSE PLANS & PRICING */}
          {activeTab === "plans" && (
            <CoursePlansManager
              plans={plans.data ?? []}
              studentsByPlan={studentsByPlan}
              presets={meta.data?.featurePresets ?? []}
              onTogglePlan={async (plan) => {
                const res = await adminSubscriptionService.setPlanStatus(plan.id, !plan.isActive);
                plans.setData((prev) => (prev ?? []).map((x) => (x.id === plan.id ? { ...x, isActive: res.isActive } : x)));
                toast.success(res.isActive ? `${plan.name} marked Active` : `${plan.name} marked Inactive`);
              }}
              onEditPlan={(plan) => setPlanDialog({ plan })}
              onDeletePlan={async (plan) => {
                if (!(await confirm({ title: `Delete the ${plan.name} plan?`, message: "Students can no longer choose it. Existing subscriptions are kept.", confirmLabel: "Delete plan", tone: "danger" }))) return;
                try {
                  plans.setData(await adminSubscriptionService.deletePlan(plan.id));
                  toast.success("Plan deleted");
                } catch (e) {
                  toast.error("Couldn't delete the plan", e instanceof Error ? e.message : undefined);
                }
              }}
            />
          )}

        </div>
      )}

      {/* Plan Dialog */}
      <Modal
        open={!!planDialog}
        onClose={() => setPlanDialog(null)}
        title={planDialog?.plan ? `Edit ${planDialog.plan.name} Plan` : "Add Course Plan"}
        size="lg"
      >
        {planDialog && (
          <PlanForm
            initial={planDialog.plan}
            presets={meta.data?.featurePresets ?? []}
            onCancel={() => setPlanDialog(null)}
            onSaved={(list) => {
              plans.setData(list);
              setPlanDialog(null);
              toast.success("Plan saved successfully");
            }}
          />
        )}
      </Modal>

      <PlanResetDialog preview={resetPreview} resetting={resetting} onClose={() => setResetPreview(null)} onConfirm={handleResetDefaults} />
    </RequirePermission>
  );
}

/** Course Plans Manager: Entrance exams & School classes */
function CoursePlansManager({
  plans,
  studentsByPlan,
  presets,
  onTogglePlan,
  onEditPlan,
  onDeletePlan,
}: {
  plans: Plan[];
  /** Plan id → students with an active subscription to it. */
  studentsByPlan: Map<string, number>;
  presets: string[];
  onTogglePlan: (p: Plan) => Promise<void>;
  onEditPlan: (p: Plan) => void;
  onDeletePlan: (p: Plan) => void;
}) {
  const toast = useToast();
  const [category, setCategory] = useState<"entrance" | "class">("entrance");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const filtered = useMemo(() => plans.filter((p) => p.category === category), [plans, category]);
  const pager = usePagination(filtered, 12);

  return (
    <div className="space-y-6">
      {/* Category selector */}
      {/* Phones: the two tabs share the full width (shorter labels) and the note goes below them. */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="grid grid-cols-2 rounded-2xl border border-navy-200 bg-white p-1 shadow-sm sm:inline-flex">
          <button
            type="button"
            onClick={() => { setCategory("entrance"); pager.setPage(1); }}
            className={cn(
              "flex min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-all sm:px-4",
              category === "entrance" ? "bg-navy-900 text-white shadow-sm" : "text-navy-600 hover:text-navy-900"
            )}
          >
            <Trophy className={cn("h-4 w-4 shrink-0", category === "entrance" ? "text-royal-300" : "text-navy-400")} />
            <span className="sm:hidden">Entrance</span>
            <span className="hidden sm:inline">Entrance Exams</span> ({plans.filter((p) => p.category === "entrance").length})
          </button>
          <button
            type="button"
            onClick={() => { setCategory("class"); pager.setPage(1); }}
            className={cn(
              "flex min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition-all sm:px-4",
              category === "class" ? "bg-navy-900 text-white shadow-sm" : "text-navy-600 hover:text-navy-900"
            )}
          >
            <GraduationCap className={cn("h-4 w-4 shrink-0", category === "class" ? "text-royal-300" : "text-navy-400")} />
            <span className="sm:hidden">Class 1–12</span>
            <span className="hidden sm:inline">Class-wise Plans 1–12</span> ({plans.filter((p) => p.category === "class").length})
          </button>
        </div>
        <p className="text-xs text-navy-500 sm:text-right">
          Edits apply immediately across landing page, test catalog, and checkout.
        </p>
      </div>

      {/* Grid of Course Plans */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
        {pager.items.map((p) => (
          <Card key={p.id} className={cn("group flex flex-col justify-between border-navy-200 transition-all hover:border-navy-300 hover:shadow-card", !p.isActive && "opacity-75 bg-navy-50/50")}>
            {/* Phones: tighter padding and type; the description is hidden and the features fold into a tap-to-open line. */}
            <CardBody className="space-y-3 px-4 pb-4 pt-3.5 sm:space-y-4 sm:px-6 sm:pb-6 sm:pt-4">
              <div className="flex items-start justify-between gap-2 sm:gap-3">
                {/* The name takes the room that is left; the icon is dropped on small phones so it never gets squeezed. */}
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl icon-chip sm:grid">
                    {category === "entrance" ? <Trophy className="h-5 w-5" /> : <GraduationCap className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0">
                    <h3 className="break-words text-[15px] font-bold leading-snug text-navy-900 sm:text-base">{p.name}</h3>
                    <p className="text-xs text-navy-500">{p.scopeName || p.category}</p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                  <StatusToggleButton
                    active={p.isActive}
                    busy={togglingId === p.id}
                    ariaLabel={p.isActive ? `Mark ${p.name} Inactive` : `Mark ${p.name} Active`}
                    onToggle={() => {
                      if (togglingId === p.id) return;
                      setTogglingId(p.id);
                      void onTogglePlan(p)
                        .catch((e) => toast.error("Couldn't update status", e instanceof Error ? e.message : undefined))
                        .finally(() => setTogglingId(null));
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`Edit ${p.name}`}
                    onClick={() => onEditPlan(p)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-navy-400 hover:bg-navy-100 hover:text-navy-900"
                    title={`Edit ${p.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${p.name}`}
                    onClick={() => onDeletePlan(p)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-navy-400 hover:bg-danger-50 hover:text-danger-600"
                    title={`Delete ${p.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Price & Tests count */}
              <div className="rounded-xl border border-navy-100 bg-surface px-3 py-2.5 sm:p-3">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-[22px] font-bold leading-none tracking-tight text-navy-900 tabular-nums sm:text-[26px]">{inr(p.price)}</span>
                  <span className="text-xs font-bold text-royal-700 bg-accent-100/60 px-2 py-0.5 rounded-full">
                    <span className="sm:hidden">{p.testCount ? `${p.testCount} tests` : "Unlimited"}</span>
                    <span className="hidden sm:inline">{p.testCount ? `${p.testCount} Tests Included` : "Unlimited Tests"}</span>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 mt-1">
                  <p className="text-[11.5px] text-navy-500 sm:text-xs">
                    {p.durationDays ? `Valid for ${p.durationDays} days` : (
                      <>
                        <span className="sm:hidden">No expiry</span>
                        <span className="hidden sm:inline">No expiry · Valid until all tests used</span>
                      </>
                    )}
                  </p>
                  <span className={cn("shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[10.5px] font-semibold", p.includesPyq === false ? "bg-navy-100 text-navy-500" : "bg-emerald-50 text-emerald-700")}>
                    {p.includesPyq === false ? "No PYQ" : "Includes PYQ"}
                  </span>
                </div>
              </div>

              {/* Students with this plan: opens Subscribers filtered to this course and plan. */}
              {(() => {
                const n = studentsByPlan.get(p.id) ?? 0;
                const body = (
                  <>
                    <span className="inline-flex items-center gap-2">
                      <span className={cn("grid h-6 w-6 place-items-center rounded-lg sm:h-7 sm:w-7", n ? "bg-royal-600 text-white" : "bg-navy-100 text-navy-400")}>
                        <Users className="h-3.5 w-3.5" />
                      </span>
                      <span className={cn("text-[13px] sm:text-sm", n ? "text-navy-800" : "text-navy-500")}>
                        <b className="tabular-nums">{n}</b> {n === 1 ? "student has" : "students have"} this plan
                      </span>
                    </span>
                    {n > 0 && <span className="text-xs font-semibold text-royal-700 group-hover/count:underline">View →</span>}
                  </>
                );
                const courseId = p.category === "class" ? p.classId : p.examId;
                return n > 0 ? (
                  <Link
                    href={`/super-admin/subscriptions?track=${p.category}${courseId ? `&course=${courseId}` : ""}&plan=${p.id}`}
                    className="group/count flex items-center justify-between gap-2 rounded-xl border border-royal-100 bg-royal-50/50 px-3 py-1.5 transition sm:py-2 hover:border-royal-300 hover:bg-royal-50"
                    title={`See the students who have ${p.name}`}
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-100 px-3 py-1.5 sm:py-2">{body}</div>
                );
              })()}

              {/* Description */}
              {p.description && <p className="hidden text-xs text-navy-600 line-clamp-2 sm:block">{p.description}</p>}

              {/* Phones: the features fold into one line that opens on tap. */}
              {(p.features?.length ?? 0) > 0 && (
                <details className="group/feat sm:hidden">
                  <summary className="flex cursor-pointer list-none items-center justify-between rounded-lg px-0.5 text-[12.5px] font-semibold text-navy-600 [&::-webkit-details-marker]:hidden">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      {`${p.features!.length} ${p.features!.length === 1 ? "feature" : "features"}`}
                    </span>
                    <ChevronDown className="h-4 w-4 text-navy-400 transition group-open/feat:rotate-180" />
                  </summary>
                  <ul className="mt-2 space-y-1 text-[12px] text-navy-700">
                    {p.features!.map((feat, idx) => (
                      <li key={idx} className="flex gap-1.5">
                        <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
                        {feat}
                      </li>
                    ))}
                  </ul>
                </details>
              )}

              {/* Features list */}
              <div className="hidden space-y-1.5 pt-1 sm:block">
                <p className="text-[11px] font-bold text-navy-400 uppercase tracking-wider">Features & Perks</p>
                <div className="flex flex-wrap gap-1.5">
                  {(p.features ?? []).map((feat, idx) => (
                    <span key={idx} className="inline-flex items-center gap-1 rounded-md bg-white border border-navy-200 px-2 py-0.5 text-[11px] text-navy-700 font-medium">
                      <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" />
                      {feat}
                    </span>
                  ))}
                  {(!p.features || p.features.length === 0) && (
                    <span className="text-xs text-navy-400 italic">No feature bullet points listed</span>
                  )}
                </div>
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
      {filtered.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
          <PaginationBar
            page={pager.page}
            pageSize={pager.pageSize}
            total={pager.total}
            onPageChange={pager.setPage}
            onPageSizeChange={pager.setPageSize}
            pageSizeOptions={[12, 24, 48]}
            className="border-t-0"
          />
        </div>
      )}
      {!filtered.length && (
        <p className="rounded-2xl border border-navy-100 bg-white p-8 text-center text-sm text-navy-500">
          No {category === "entrance" ? "entrance exam" : "class"} plans configured yet.
        </p>
      )}
    </div>
  );
}

/** Enhanced PlanForm with Preset Feature Chips */
function PlanForm({
  initial,
  presets = [],
  onCancel,
  onSaved,
}: {
  initial?: Plan;
  presets?: string[];
  onCancel: () => void;
  onSaved: (plans: Plan[]) => void;
}) {
  const classes = useAsync(() => catalogService.classes(), []);
  const exams = useAsync(() => catalogService.exams(), []);
  const [v, setV] = useState<PlanInput>({
    category: initial?.category ?? "entrance",
    classId: initial?.classId ?? null,
    examId: initial?.examId ?? null,
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    price: initial?.price ?? 999,
    testCount: initial ? initial.testCount : 100,
    features: initial?.features ?? [
      "Adaptive analysis (50–60 min)",
      "Chapter-wise notes",
      "Detailed solutions & result analysis",
      "Overall percentage & topic mastery",
    ],
    durationDays: initial?.durationDays ?? null,
    includesPyq: initial?.includesPyq ?? true,
    isActive: initial?.isActive ?? true,
  });

  const [featuresText, setFeaturesText] = useState((initial?.features ?? v.features).join("\n"));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof PlanInput>(k: K, val: PlanInput[K]) => setV((s) => ({ ...s, [k]: val }));

  // Preset chips handler
  const currentLines = useMemo(() => featuresText.split("\n").map((x) => x.trim()).filter(Boolean), [featuresText]);

  const togglePreset = (preset: string) => {
    if (currentLines.includes(preset)) {
      setFeaturesText(currentLines.filter((x) => x !== preset).join("\n"));
    } else {
      setFeaturesText([...currentLines, preset].join("\n"));
    }
  };

  const defaultPresets = presets.length > 0 ? presets : [
    "Adaptive analysis (50–60 min)",
    "Chapter-wise notes",
    "Detailed solutions & result analysis",
    "Overall percentage & topic mastery",
    "Topic tests for every topic",
    "Practice tests from any topics you pick",
    "Exam pattern negative marking",
    "Step-by-step hints & formulas",
    "All subjects included",
  ];

  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!v.name.trim()) return setErr("Give the plan a name.");
        if (v.category === "class" ? !v.classId : !v.examId) return setErr(v.category === "class" ? "Choose the class." : "Choose the exam.");
        setSaving(true);
        setErr(null);
        try {
          const features = featuresText.split("\n").map((x) => x.trim()).filter(Boolean);
          const saved = await adminSubscriptionService.savePlan(
            {
              ...v,
              features,
              classId: v.category === "class" ? v.classId : null,
              examId: v.category === "entrance" ? v.examId : null,
              description: v.description || null,
            },
            initial?.id
          );
          onSaved(saved);
        } catch (e2) {
          setErr(e2 instanceof Error ? e2.message : "Couldn't save the plan.");
        } finally {
          setSaving(false);
        }
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-navy-800">Plan Category</span>
          <select value={v.category} onChange={(e) => set("category", e.target.value as PlanInput["category"])} className="h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-900">
            <option value="entrance">Entrance exam</option>
            <option value="class">School Class (1–12)</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-navy-800">{v.category === "class" ? "Target Class" : "Target Exam"}</span>
          {v.category === "class" ? (
            <select
              value={v.classId ?? ""}
              onChange={(e) => {
                const c = classes.data?.find((x) => x.id === e.target.value);
                setV((s) => ({ ...s, classId: e.target.value || null, name: s.name || c?.name || "" }));
              }}
              className="h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-900"
            >
              <option value="">Choose class…</option>
              {(classes.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={v.examId ?? ""}
              onChange={(e) => {
                const x = exams.data?.find((y) => y.id === e.target.value);
                setV((s) => ({ ...s, examId: e.target.value || null, name: s.name || x?.shortName || "" }));
              }}
              className="h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-900"
            >
              <option value="">Choose exam…</option>
              {(exams.data ?? []).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          )}
        </label>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Display Name" placeholder="e.g. NEET UG or Class 10" value={v.name} onChange={(e) => set("name", e.target.value)} data-autofocus />
        <Field label="Description" placeholder="e.g. Complete NEET UG test package with notes" value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Price (₹)" type="number" min={0} value={String(v.price)} onChange={(e) => set("price", Math.max(0, Math.round(Number(e.target.value) || 0)))} />
        <Field label="Tests in Package" type="number" min={1} placeholder="Unlimited" value={v.testCount ? String(v.testCount) : ""} onChange={(e) => set("testCount", e.target.value ? Math.max(1, Math.round(Number(e.target.value) || 1)) : null)} hint="Leave empty for unlimited" />
        <Field label="Validity (Days)" type="number" min={1} placeholder="No expiry" value={v.durationDays ? String(v.durationDays) : ""} onChange={(e) => set("durationDays", e.target.value ? Math.max(1, Math.round(Number(e.target.value) || 1)) : null)} hint="Empty = until tests used" />
      </div>

      {/* Included perks + preset chips side-by-side to keep modal compact */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_1.15fr] items-start">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-navy-800">What&rsquo;s included (one perk per line)</span>
          <textarea
            value={featuresText}
            onChange={(e) => setFeaturesText(e.target.value)}
            rows={4}
            placeholder={"Adaptive analysis (50–60 min)\nChapter-wise notes\nDetailed solutions & result analysis"}
            className="w-full rounded-xl border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
          />
        </label>
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-navy-800">Quick-add feature presets</span>
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-navy-100 bg-surface/60 p-2.5">
            {defaultPresets.map((preset) => {
              const active = currentLines.includes(preset);
              return (
                <button
                  type="button"
                  key={preset}
                  onClick={() => togglePreset(preset)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-medium transition-colors border",
                    active
                      ? "bg-accent-100 border-accent-300 text-navy-950 font-semibold"
                      : "bg-white border-navy-200 text-navy-600 hover:border-navy-300 hover:text-navy-900"
                  )}
                >
                  {active ? `✓ ${preset}` : `+ ${preset}`}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {err && <p className="rounded-xl bg-danger-50 px-3.5 py-2 text-sm text-danger-700">{err}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-navy-100 pt-3">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-navy-700">
            <input type="checkbox" checked={v.isActive} onChange={(e) => set("isActive", e.target.checked)} className="h-4 w-4 rounded border-navy-300 text-primary-600 focus:ring-primary-500" />
            Show publicly
          </label>
          <label className="flex items-center gap-2 text-sm text-navy-700">
            <input type="checkbox" checked={v.includesPyq ?? true} onChange={(e) => set("includesPyq", e.target.checked)} className="h-4 w-4 rounded border-navy-300 text-primary-600 focus:ring-primary-500" />
            Includes PYQ
          </label>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            {initial ? "Save Plan Changes" : "Create Plan"}
          </Button>
        </div>
      </div>
    </form>
  );
}
