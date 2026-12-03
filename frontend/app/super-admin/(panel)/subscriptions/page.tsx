"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  FileText,
  GraduationCap,
  Layers,
  ListChecks,
  Pencil,
  Plus,
  RotateCcw,
  Sliders,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminSubscriptionService, inr } from "@/services/subscription.service";
import { adminGapsService } from "@/services/gaps.service";
import { catalogService } from "@/services/catalog.service";
import type { AdminSubscription, Plan, PlanInput, PlanMeta, SubscriptionStatus } from "@/types/subscription";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable, SearchInput, selectSm } from "@/components/admin/DataTable";
import { StatusToggleButton } from "@/components/admin/StatusToggleButton";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Avatar } from "@/components/common/Avatar";
import { Button, ButtonLink } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { formatMinutes, formatRelative } from "@/utils/format";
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

type ViewTab = "subscribers" | "plans" | "rules";

export default function SubscriptionsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const [activeTab, setActiveTab] = useState<ViewTab>("subscribers");
  const { data, loading, error, reload } = useAsync(() => adminSubscriptionService.list("all"), []);
  const plans = useAsync(() => adminSubscriptionService.plans(), []);
  const meta = useAsync(() => adminSubscriptionService.meta(), []);

  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | SubscriptionStatus>("all");

  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("status");
    if (status && status in STATUS_BADGE) {
      setActiveTab("subscribers");
      setFilter(status as SubscriptionStatus);
    }
  }, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [planDialog, setPlanDialog] = useState<{ plan?: Plan } | null>(null);
  const [resetting, setResetting] = useState(false);

  // Filter subscriptions
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.subscriptions ?? []).filter(
      (s) => (filter === "all" || s.status === filter) && (!t || (s.student.name ?? "").toLowerCase().includes(t) || (s.student.email ?? "").toLowerCase().includes(t))
    );
  }, [data, q, filter]);
  const pending = (data?.subscriptions ?? []).filter((s) => s.status === "pending");

  const act = async (s: AdminSubscription, action: "approve" | "reject" | "cancel") => {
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
      cancel: {
        title: `Cancel ${s.student.name}'s ${s.planName} plan?`,
        message: "The plan ends now and those tests lock again.",
        confirmLabel: "Cancel plan",
        tone: "danger" as const,
      },
    }[action];
    if (!(await confirm(ask))) return;
    setBusy(`${action}-${s.id}`);
    try {
      await adminSubscriptionService[action](s.id);
      toast.success(action === "approve" ? `${s.student.name}'s ${s.planName} plan is active` : action === "reject" ? "Request rejected" : "Subscription cancelled");
      reload();
    } catch (e) {
      toast.error("Action failed", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  /** Record money returned */
  const refund = async (s: AdminSubscription) => {
    const ok = await confirm({
      title: `Refund ${s.student.name}'s ${s.planName} package?`,
      message: `Record that ${inr(s.amount)} was paid back (do the actual refund in Razorpay or by UPI). The package closes at once and leaves the revenue figures.`,
      confirmLabel: "Mark refunded",
      tone: "danger",
    });
    if (!ok) return;
    setBusy(`refund-${s.id}`);
    try {
      await adminGapsService.refund(s.id);
      toast.success("Refund recorded", `${s.planName} for ${s.student.name} is closed.`);
      reload();
    } catch (e) {
      toast.error("Couldn't record the refund", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const handleResetDefaults = async () => {
    const ok = await confirm({
      title: "Reset course plans & pricing to defaults?",
      message: "This will sync all entrance exams and class plans to the baseline configuration defined in backend/config/course_settings.php. Existing student subscriptions will not be affected.",
      confirmLabel: "Reset to defaults",
      tone: "danger",
    });
    if (!ok) return;
    setResetting(true);
    try {
      const res = await adminSubscriptionService.resetDefaults();
      plans.setData(res.plans);
      toast.success("Reset complete", res.message);
    } catch (e) {
      toast.error("Reset failed", e instanceof Error ? e.message : undefined);
    } finally {
      setResetting(false);
    }
  };

  return (
    <RequirePermission perm="subscriptions.manage">
      <PageHeader
        title="Courses, Pricing & Subscriptions"
        description="Student subscriptions, package pricing and test counts."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              loading={resetting}
              onClick={handleResetDefaults}
              title="Sync all course prices, test counts, and features from config/course_settings.php"
            >
              Sync from Config
            </Button>
            <Button size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setPlanDialog({})}>
              Add Course Plan
            </Button>
          </div>
        }
      />

      {loading && !data ? (
        <CardSkeleton lines={4} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load subscriptions."} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          {/* Navigation Tabs */}
          <div className="flex border-b border-navy-200">
            <nav className="-mb-px flex space-x-6">
              <button
                onClick={() => setActiveTab("subscribers")}
                className={cn(
                  "flex items-center gap-2 border-b-2 py-3 text-sm font-semibold transition-colors",
                  activeTab === "subscribers" ? "border-primary-600 text-primary-600" : "border-transparent text-navy-500 hover:border-navy-300 hover:text-navy-700"
                )}
              >
                <Crown className="h-4 w-4" />
                Subscribers & Requests
                {pending.length > 0 && (
                  <span className="rounded-full bg-accent-500/15 px-2 py-0.5 text-xs font-bold text-royal-700">{pending.length}</span>
                )}
              </button>
              <button
                onClick={() => setActiveTab("plans")}
                className={cn(
                  "flex items-center gap-2 border-b-2 py-3 text-sm font-semibold transition-colors",
                  activeTab === "plans" ? "border-primary-600 text-primary-600" : "border-transparent text-navy-500 hover:border-navy-300 hover:text-navy-700"
                )}
              >
                <Layers className="h-4 w-4" />
                Course Pricing & Features ({plans.data?.length ?? 0})
              </button>
              <button
                onClick={() => setActiveTab("rules")}
                className={cn(
                  "flex items-center gap-2 border-b-2 py-3 text-sm font-semibold transition-colors",
                  activeTab === "rules" ? "border-primary-600 text-primary-600" : "border-transparent text-navy-500 hover:border-navy-300 hover:text-navy-700"
                )}
              >
                <Sliders className="h-4 w-4" />
                Global Test Setup & Rules
              </button>
            </nav>
          </div>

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
                <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <SearchInput value={q} onChange={setQ} placeholder="Search student by name or email" />
                  <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className={selectSm} aria-label="Filter by status">
                    <option value="all">All subscriptions</option>
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="used_up">Used up</option>
                    <option value="expired">Expired</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="rejected">Rejected</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </div>
                <DataTable
                  rows={rows}
                  rowKey={(r) => r.id}
                  pageSize={10}
                  empty={<EmptyState icon={<Crown className="h-5 w-5" />} title="No subscriptions yet" description="Requests from students appear here." />}
                  columns={[
                    {
                      key: "student",
                      header: "Student",
                      cell: (r) => (
                        <div className="min-w-0">
                          <p className="truncate font-medium text-navy-900">{r.student.name}</p>
                          <p className="truncate text-xs text-navy-500">{r.student.email}</p>
                        </div>
                      ),
                    },
                    {
                      key: "plan",
                      header: "Plan & Price",
                      cell: (r) => (
                        <span>
                          {r.planName} · {inr(r.amount)}
                          {r.couponCode && <span className="ml-1 text-xs text-royal-700">({r.couponCode})</span>}
                          {r.refundAmount != null && <span className="block text-xs text-danger-600">Refunded {inr(r.refundAmount)}</span>}
                        </span>
                      ),
                    },
                    {
                      key: "period",
                      header: "Tests Left",
                      cell: (r) => (r.status === "pending" || r.status === "rejected" ? "—" : r.testsLeft === null ? "Unlimited" : `${r.testsLeft} of ${r.testCount}`),
                    },
                    {
                      key: "status",
                      header: "Status",
                      cell: (r) => {
                        // A status the page doesn't know (e.g. edited by hand in the database) shows as-is instead of crashing.
                        const b = STATUS_BADGE[r.status] ?? { tone: "neutral" as const, label: String(r.status).replace(/_/g, " ") };
                        return <Badge tone={b.tone}>{b.label}</Badge>;
                      },
                    },
                    {
                      key: "x",
                      header: "",
                      align: "right",
                      cell: (r) => (
                        <span className="flex justify-end gap-3">
                          {(r.status === "active" || r.status === "used_up" || r.status === "expired" || r.status === "cancelled") && r.startsAt && !r.refundedAt && r.amount > 0 && (
                            <button className="text-xs font-semibold text-navy-600 hover:underline disabled:opacity-50" disabled={!!busy} onClick={() => void refund(r)}>
                              Refund
                            </button>
                          )}
                          {r.status === "active" && (
                            <button className="text-xs font-semibold text-danger-600 hover:underline disabled:opacity-50" disabled={!!busy} onClick={() => void act(r, "cancel")}>
                              Cancel
                            </button>
                          )}
                        </span>
                      ),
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

          {/* TAB 3: GLOBAL TEST SETUP & RULES */}
          {activeTab === "rules" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <FreeTestsCard current={data.freeTestLimit} onSaved={reload} />
              <Card>
                <CardHeader
                  title="Test rules"
                  subtitle="Default questions, time and marking. Each class or exam can have its own rules in Test settings."
                  action={
                    <ButtonLink size="sm" variant="outline" href="/super-admin/test-settings">
                      Open Test Rules Editor
                    </ButtonLink>
                  }
                />
                <CardBody className="space-y-4">
                  {meta.data?.testRules ? (
                    <div className="grid grid-cols-2 gap-4">
                      <div className="rounded-xl border border-navy-100 bg-surface p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-navy-500 uppercase tracking-wider">
                          <ListChecks className="h-4 w-4 text-primary-600" />
                          Questions per Test
                        </div>
                        <p className="mt-1 font-display text-2xl font-bold text-navy-900">{meta.data.testRules.totalQuestions}</p>
                        <p className="mt-1 text-xs text-navy-400">Questions selected per attempt</p>
                      </div>
                      <div className="rounded-xl border border-navy-100 bg-surface p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-navy-500 uppercase tracking-wider">
                          <Clock className="h-4 w-4 text-royal-600" />
                          Duration Limit
                        </div>
                        <p className="mt-1 font-display text-2xl font-bold text-navy-900">{formatMinutes(meta.data.testRules.durationMinutes)}</p>
                        <p className="mt-1 text-xs text-navy-400">Server-enforced timer countdown</p>
                      </div>
                      <div className="rounded-xl border border-navy-100 bg-surface p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-navy-500 uppercase tracking-wider">
                          <Sparkles className="h-4 w-4 text-emerald-600" />
                          Correct Answer
                        </div>
                        <p className="mt-1 font-display text-2xl font-bold text-navy-900">+{meta.data.testRules.marksPerQuestion}</p>
                        <p className="mt-1 text-xs text-navy-400">Marks awarded</p>
                      </div>
                      <div className="rounded-xl border border-navy-100 bg-surface p-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-navy-500 uppercase tracking-wider">
                          <X className="h-4 w-4 text-danger-600" />
                          Negative Marking
                        </div>
                        <p className="mt-1 font-display text-2xl font-bold text-navy-900">−{meta.data.testRules.negativeMarks}</p>
                        <p className="mt-1 text-xs text-navy-400">Marks deducted for wrong answer</p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-navy-500">Loading test rules...</p>
                  )}
                  <p className="text-xs text-navy-500">
                    Test rules apply dynamically to every new test attempt. To adjust question limits, durations, or marking weights, click &ldquo;Open Test Rules Editor&rdquo;.
                  </p>
                </CardBody>
              </Card>
            </div>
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
    </RequirePermission>
  );
}

/** Course Plans Manager: Entrance exams & School classes */
function CoursePlansManager({
  plans,
  presets,
  onTogglePlan,
  onEditPlan,
  onDeletePlan,
}: {
  plans: Plan[];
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
      <div className="flex items-center justify-between">
        <div className="inline-flex rounded-2xl border border-navy-200 bg-white p-1 shadow-sm">
          <button
            onClick={() => { setCategory("entrance"); pager.setPage(1); }}
            className={cn(
              "flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
              category === "entrance" ? "bg-navy-900 text-white shadow-sm" : "text-navy-600 hover:text-navy-900"
            )}
          >
            <Trophy className="h-4 w-4 text-accent-400" />
            Entrance Exams ({plans.filter((p) => p.category === "entrance").length})
          </button>
          <button
            onClick={() => { setCategory("class"); pager.setPage(1); }}
            className={cn(
              "flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all",
              category === "class" ? "bg-navy-900 text-white shadow-sm" : "text-navy-600 hover:text-navy-900"
            )}
          >
            <GraduationCap className="h-4 w-4 text-accent-400" />
            Class-wise Plans 1–12 ({plans.filter((p) => p.category === "class").length})
          </button>
        </div>
        <p className="text-xs text-navy-500">
          Edits apply immediately across landing page, test catalog, and checkout.
        </p>
      </div>

      {/* Grid of Course Plans */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {pager.items.map((p) => (
          <Card key={p.id} className={cn("group flex flex-col justify-between border-navy-200 transition-all hover:border-navy-300 hover:shadow-card", !p.isActive && "opacity-75 bg-navy-50/50")}>
            <CardBody className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl icon-chip">
                    {category === "entrance" ? <Trophy className="h-5 w-5" /> : <GraduationCap className="h-5 w-5" />}
                  </span>
                  <div>
                    <h3 className="font-bold text-navy-900">{p.name}</h3>
                    <p className="text-xs text-navy-500">{p.scopeName || p.category}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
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
                    onClick={() => onEditPlan(p)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-navy-400 hover:bg-navy-100 hover:text-navy-900"
                    title={`Edit ${p.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => onDeletePlan(p)}
                    className="grid h-8 w-8 place-items-center rounded-lg text-navy-400 hover:bg-danger-50 hover:text-danger-600"
                    title={`Delete ${p.name}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Price & Tests count */}
              <div className="rounded-xl bg-surface p-3 border border-navy-100">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-[26px] font-bold leading-none tracking-tight text-navy-900 tabular-nums">{inr(p.price)}</span>
                  <span className="text-xs font-bold text-royal-700 bg-accent-100/60 px-2 py-0.5 rounded-full">
                    {p.testCount ? `${p.testCount} Tests Included` : "Unlimited Tests"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-navy-500">
                  {p.durationDays ? `Valid for ${p.durationDays} days` : "No expiry · Valid until all tests used"}
                </p>
              </div>

              {/* Description */}
              {p.description && <p className="text-xs text-navy-600 line-clamp-2">{p.description}</p>}

              {/* Features list */}
              <div className="space-y-1.5 pt-1">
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

/** Free tests limit card */
function FreeTestsCard({ current, onSaved }: { current: number; onSaved: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState(String(current));
  const [saving, setSaving] = useState(false);
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 0 && n <= 1000;
  return (
    <Card>
      <CardHeader
        title="Free Mock Tests Allowance"
        subtitle="Universal free mock tests unlocked for every new student on their first track (class or entrance)."
      />
      <CardBody className="space-y-4">
        <form
          className="flex items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!valid) return;
            setSaving(true);
            try {
              await adminSubscriptionService.setFreeTests(n);
              toast.success(`Free mock tests limit set to ${n}`);
              onSaved();
            } catch (err) {
              toast.error("Couldn't save", err instanceof Error ? err.message : undefined);
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="flex-1">
            <Field
              label="Free tests per student"
              type="number"
              min={0}
              max={1000}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              error={valid ? undefined : "Enter 0–1000"}
              hint="Controls the free trial badge on the Landing Page and Test Catalog"
            />
          </div>
          <Button type="submit" loading={saving} disabled={!valid || n === current}>
            Save Quota
          </Button>
        </form>
        <p className="text-xs text-navy-500">
          Once updated, students see the updated free test count immediately across the Landing Page Hero, Highlights Bar, and Test Catalog pages.
        </p>
      </CardBody>
    </Card>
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
        <label className="flex items-center gap-2 text-sm text-navy-700">
          <input type="checkbox" checked={v.isActive} onChange={(e) => set("isActive", e.target.checked)} className="h-4 w-4 rounded border-navy-300 text-primary-600 focus:ring-primary-500" />
          Show this plan publicly to students
        </label>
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
