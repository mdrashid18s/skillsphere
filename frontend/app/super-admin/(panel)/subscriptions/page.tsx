"use client";

import { useMemo, useState } from "react";
import { Check, Clock, Crown, IndianRupee, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminSubscriptionService, inr } from "@/services/subscription.service";
import { adminGapsService } from "@/services/gaps.service";
import { catalogService } from "@/services/catalog.service";
import type { AdminSubscription, Plan, PlanInput, SubscriptionStatus } from "@/types/subscription";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable, SearchInput, selectSm } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { StatTile } from "@/components/dashboard/StatTile";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Avatar } from "@/components/common/Avatar";
import { Button } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { formatDate, formatRelative } from "@/utils/format";

const STATUS_BADGE: Record<SubscriptionStatus, { tone: "warning" | "success" | "neutral" | "danger"; label: string }> = {
  pending: { tone: "warning", label: "Pending" },
  used_up: { tone: "neutral", label: "Used up" },
  active: { tone: "success", label: "Active" },
  expired: { tone: "neutral", label: "Expired" },
  rejected: { tone: "danger", label: "Rejected" },
  cancelled: { tone: "neutral", label: "Cancelled" },
  refunded: { tone: "danger", label: "Refunded" },
};

export default function SubscriptionsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useAsync(() => adminSubscriptionService.list("all"), []);
  const plans = useAsync(() => adminSubscriptionService.plans(), []);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | SubscriptionStatus>("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [planDialog, setPlanDialog] = useState<{ plan?: Plan } | null>(null);

  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (data?.subscriptions ?? []).filter(
      (s) => (filter === "all" || s.status === filter) && (!t || (s.student.name ?? "").toLowerCase().includes(t) || (s.student.email ?? "").toLowerCase().includes(t)),
    );
  }, [data, q, filter]);
  const pending = (data?.subscriptions ?? []).filter((s) => s.status === "pending");

  const act = async (s: AdminSubscription, action: "approve" | "reject" | "cancel") => {
    const ask = {
      approve: { title: `Approve ${s.student.name}'s ${s.planName} plan?`, message: `Confirm you have received ${inr(s.amount)}. The ${s.planName} package (${s.testCount ? `${s.testCount} tests` : "unlimited tests"} + notes) unlocks.`, confirmLabel: "Approve", tone: "primary" as const },
      reject: { title: `Reject this request?`, message: `${s.student.name}'s request for ${s.planName} will be rejected.`, confirmLabel: "Reject", tone: "danger" as const },
      cancel: { title: `Cancel ${s.student.name}'s ${s.planName} plan?`, message: "The plan ends now and those tests lock again.", confirmLabel: "Cancel plan", tone: "danger" as const },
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

  /** Record money returned (paid back in Razorpay / UPI): the package closes and leaves revenue. */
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

  return (
    <RequirePermission perm="subscriptions.manage">
      <PageHeader eyebrow="Revenue" title="Subscriptions" description="Approve exam-plan requests after payment, manage the plan for each exam and class, and set the free tests." />
      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <CardSkeleton key={i} lines={1} />
          ))}
        </div>
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load subscriptions."} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile index={0} label="Pending requests" value={data.stats.pending} icon={<Clock />} />
            <StatTile index={1} label="Active subscribers" value={data.stats.active} icon={<Crown />} />
            <StatTile index={2} label="Approved revenue" value={data.stats.revenue} format={(v) => inr(Math.round(v))} icon={<IndianRupee />} />
            <StatTile index={3} label="Free tests per student" value={data.freeTestLimit} icon={<Sparkles />} />
          </div>

          {/* Requests waiting for approval */}
          <Card>
            <CardHeader title="Waiting for approval" subtitle="Approve once you have received the payment. Time is added after any plan the student already has." />
            <CardBody>
              {!pending.length ? (
                <p className="rounded-xl bg-surface px-4 py-6 text-center text-sm text-navy-500">No pending requests.</p>
              ) : (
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
              )}
            </CardBody>
          </Card>

          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            {/* All subscriptions */}
            <Card>
              <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                <SearchInput value={q} onChange={setQ} placeholder="Search student" />
                <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className={selectSm} aria-label="Filter by status">
                  <option value="all">All subscriptions</option>
                  <option value="active">Active</option>
                  <option value="pending">Pending</option>
                  <option value="expired">Expired</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="rejected">Rejected</option>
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
                    header: "Plan",
                    cell: (r) => (
                      <span>
                        {r.planName} · {inr(r.amount)}
                        {r.couponCode && <span className="ml-1 text-xs text-accent-700">({r.couponCode})</span>}
                        {r.refundAmount != null && <span className="block text-xs text-danger-600">Refunded {inr(r.refundAmount)}</span>}
                      </span>
                    ),
                  },
                  { key: "period", header: "Tests left", cell: (r) => (r.status === "pending" || r.status === "rejected" ? "—" : r.testsLeft === null ? "Unlimited" : `${r.testsLeft} of ${r.testCount}`) },
                  { key: "status", header: "Status", cell: (r) => <Badge tone={STATUS_BADGE[r.status].tone}>{STATUS_BADGE[r.status].label}</Badge> },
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

            <div className="space-y-6">
              <FreeTestsCard current={data.freeTestLimit} onSaved={reload} />
              <Card>
                <CardHeader
                  title="Plans"
                  subtitle="What students can choose"
                  action={
                    <Button size="sm" variant="outline" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setPlanDialog({})}>
                      Add plan
                    </Button>
                  }
                />
                <CardBody className="space-y-2.5">
                  {(plans.data ?? []).map((p) => (
                    <div key={p.id} className="flex items-center gap-3 rounded-xl border border-navy-100 p-3.5">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-navy-900 text-accent-300">
                        <Crown className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 text-sm font-semibold text-navy-900">
                          {p.name} {!p.isActive && <Badge>Hidden</Badge>}
                        </p>
                        <p className="text-xs text-navy-500">
                          {inr(p.price)} · {p.testCount ? `${p.testCount} tests` : "Unlimited"}{p.durationDays ? ` · ${p.durationDays} days` : ""}
                        </p>
                      </div>
                      <button className="grid h-8 w-8 place-items-center rounded-lg text-navy-400 hover:bg-navy-50 hover:text-navy-800" aria-label={`Edit ${p.name}`} onClick={() => setPlanDialog({ plan: p })}>
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        className="grid h-8 w-8 place-items-center rounded-lg text-navy-400 hover:bg-danger-50 hover:text-danger-600"
                        aria-label={`Delete ${p.name}`}
                        onClick={async () => {
                          if (!(await confirm({ title: `Delete the ${p.name} plan?`, message: "Students can no longer choose it. Existing subscriptions are kept.", confirmLabel: "Delete plan", tone: "danger" }))) return;
                          try {
                            plans.setData(await adminSubscriptionService.deletePlan(p.id));
                            toast.success("Plan deleted");
                          } catch (e) {
                            toast.error("Couldn't delete the plan", e instanceof Error ? e.message : undefined);
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                  {!plans.data?.length && <p className="rounded-xl bg-surface px-4 py-6 text-center text-sm text-navy-500">No plans yet. Add one so students can subscribe.</p>}
                </CardBody>
              </Card>
            </div>
          </div>
        </div>
      )}

      <Modal open={!!planDialog} onClose={() => setPlanDialog(null)} title={planDialog?.plan ? `Edit ${planDialog.plan.name}` : "Add a plan"}>
        {planDialog && (
          <PlanForm
            initial={planDialog.plan}
            onCancel={() => setPlanDialog(null)}
            onSaved={(list) => {
              plans.setData(list);
              setPlanDialog(null);
              toast.success("Plan saved");
            }}
          />
        )}
      </Modal>
    </RequirePermission>
  );
}

function FreeTestsCard({ current, onSaved }: { current: number; onSaved: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState(String(current));
  const [saving, setSaving] = useState(false);
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= 0 && n <= 1000;
  return (
    <Card>
      <CardHeader title="Free tests" subtitle="Free tests per student, on one track only: class or entrance, whichever their first test is. A test counts when it is started." />
      <CardBody>
        <form
          className="flex items-end gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!valid) return;
            setSaving(true);
            try {
              await adminSubscriptionService.setFreeTests(n);
              toast.success(`Free tests set to ${n}`);
              onSaved();
            } catch (err) {
              toast.error("Couldn't save", err instanceof Error ? err.message : undefined);
            } finally {
              setSaving(false);
            }
          }}
        >
          <div className="flex-1">
            <Field label="Free tests per student" type="number" min={0} max={1000} value={value} onChange={(e) => setValue(e.target.value)} error={valid ? undefined : "Enter 0–1000"} />
          </div>
          <Button type="submit" loading={saving} disabled={!valid || n === current}>
            Save
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}

function PlanForm({ initial, onCancel, onSaved }: { initial?: Plan; onCancel: () => void; onSaved: (plans: Plan[]) => void }) {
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
    features: initial?.features ?? ["Chapter-wise notes", "Detailed solutions & result analysis", "Skill score & topic mastery"],
    durationDays: initial?.durationDays ?? null,
    isActive: initial?.isActive ?? true,
  });
  const [featuresText, setFeaturesText] = useState((initial?.features ?? v.features).join("\n"));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof PlanInput>(k: K, val: PlanInput[K]) => setV((s) => ({ ...s, [k]: val }));

  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!v.name.trim()) return setErr("Give the plan a name.");
        if (v.category === "class" ? !v.classId : !v.examId) return setErr(v.category === "class" ? "Choose the class." : "Choose the exam.");
        setSaving(true);
        setErr(null);
        try {
          const features = featuresText.split("\n").map((x) => x.trim()).filter(Boolean);
          onSaved(await adminSubscriptionService.savePlan({ ...v, features, classId: v.category === "class" ? v.classId : null, examId: v.category === "entrance" ? v.examId : null, description: v.description || null }, initial?.id));
        } catch (e2) {
          setErr(e2 instanceof Error ? e2.message : "Couldn't save the plan.");
        } finally {
          setSaving(false);
        }
      }}
    >
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-navy-800">Plan for</span>
          <select value={v.category} onChange={(e) => set("category", e.target.value as PlanInput["category"])} className="h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-900">
            <option value="entrance">Entrance exam</option>
            <option value="class">Class</option>
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-navy-800">{v.category === "class" ? "Class" : "Exam"}</span>
          {v.category === "class" ? (
            <select
              value={v.classId ?? ""}
              onChange={(e) => {
                const c = classes.data?.find((x) => x.id === e.target.value);
                setV((s) => ({ ...s, classId: e.target.value || null, name: s.name || c?.name || "" }));
              }}
              className="h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-900"
            >
              <option value="">Choose…</option>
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
              <option value="">Choose…</option>
              {(exams.data ?? []).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          )}
        </label>
      </div>
      <Field label="Plan name" placeholder="e.g. NEET" value={v.name} onChange={(e) => set("name", e.target.value)} data-autofocus />
      <Field label="Description" placeholder="e.g. NEET test package with notes" value={v.description ?? ""} onChange={(e) => set("description", e.target.value)} />
      <div className="grid grid-cols-3 gap-3">
        <Field label="Price (₹)" type="number" min={0} value={String(v.price)} onChange={(e) => set("price", Math.max(0, Math.round(Number(e.target.value) || 0)))} />
        <Field label="Tests in package" type="number" min={1} placeholder="Unlimited" value={v.testCount ? String(v.testCount) : ""} onChange={(e) => set("testCount", e.target.value ? Math.max(1, Math.round(Number(e.target.value) || 1)) : null)} />
        <Field label="Validity (days)" type="number" min={1} placeholder="No expiry" value={v.durationDays ? String(v.durationDays) : ""} onChange={(e) => set("durationDays", e.target.value ? Math.max(1, Math.round(Number(e.target.value) || 1)) : null)} />
      </div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-navy-800">What&rsquo;s included (one per line)</span>
        <textarea value={featuresText} onChange={(e) => setFeaturesText(e.target.value)} rows={4} placeholder={"Chapter-wise notes\nDetailed solutions & result analysis"} className="w-full rounded-xl border border-navy-200 bg-white px-3 py-2.5 text-sm text-navy-900 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100" />
        <span className="mt-1 block text-xs text-navy-500">Leave Tests empty for unlimited, and Validity empty for no expiry.</span>
      </label>
      <label className="flex items-center gap-2 text-sm text-navy-700">
        <input type="checkbox" checked={v.isActive} onChange={(e) => set("isActive", e.target.checked)} className="h-4 w-4 rounded border-navy-300" />
        Show this plan to students
      </label>
      {err && <p className="rounded-xl bg-danger-50 px-3.5 py-2.5 text-sm text-danger-700">{err}</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {initial ? "Save plan" : "Add plan"}
        </Button>
      </div>
    </form>
  );
}
