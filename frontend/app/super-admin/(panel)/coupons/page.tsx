"use client";

import { useState } from "react";
import { Pencil, Plus, TicketPercent, Trash2 } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { couponService, type AdminCoupon, type CouponInput } from "@/services/gaps.service";
import { adminSubscriptionService, inr } from "@/services/subscription.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable } from "@/components/admin/DataTable";
import { StatusToggleButton } from "@/components/admin/StatusToggleButton";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { SelectMenu } from "@/components/common/SelectMenu";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { ApiError } from "@/types/api";
import type { Plan } from "@/types/subscription";
import { formatDate } from "@/utils/format";

const input = "h-10 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm outline-none focus:border-navy-400";
const label = "mb-1.5 block text-sm font-medium text-navy-700";
const toLocal = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

function CouponForm({ initial, plans, onSaved, onCancel }: { initial?: AdminCoupon; plans: Plan[]; onSaved: (c: AdminCoupon) => void; onCancel: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<CouponInput>({
    code: initial?.code ?? "",
    description: initial?.description ?? "",
    type: initial?.type ?? "percent",
    value: initial?.value ?? 10,
    planId: initial?.planId ?? null,
    maxUses: initial?.maxUses ?? null,
    maxUsesPerStudent: initial?.maxUsesPerStudent ?? 1,
    startsAt: toLocal(initial?.startsAt ?? null) || null,
    endsAt: toLocal(initial?.endsAt ?? null) || null,
    isActive: initial?.isActive ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof CouponInput>(k: K, v: CouponInput[K]) => setF((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      onSaved(await couponService.save(f, initial?.id));
      toast.success(initial ? "Coupon updated" : "Coupon created");
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) setErrors(Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0]])));
      else toast.error("Couldn't save the coupon", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const err = (k: string) => errors[k] && <p className="mt-1 text-xs text-danger-600">{errors[k]}</p>;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={label} htmlFor="cp-code">Code</label>
          <input id="cp-code" value={f.code} onChange={(e) => set("code", e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40))} placeholder="e.g. NEET20" className={`${input} font-semibold tracking-wider`} />
          {err("code")}
        </div>
        <div>
          <span className={label}>Package</span>
          <SelectMenu
            size="sm"
            ariaLabel="Package"
            value={f.planId ?? ""}
            onChange={(v) => set("planId", v || null)}
            options={[
              { value: "", label: "Every package" },
              ...plans.map((p) => ({ value: p.id, label: `${p.name} (${inr(p.price)})` })),
            ]}
          />
        </div>
        <div>
          <span className={label}>Discount</span>
          <div className="flex gap-2">
            <SelectMenu
              size="sm"
              ariaLabel="Discount type"
              value={f.type}
              onChange={(v) => set("type", v as "percent" | "flat")}
              className="w-28 shrink-0"
              options={[
                { value: "percent", label: "% off" },
                { value: "flat", label: "₹ off" },
              ]}
            />
            <input type="number" min={1} max={f.type === "percent" ? 100 : 100000} value={f.value} onChange={(e) => set("value", Number(e.target.value))} className={input} aria-label="Discount value" />
          </div>
          {err("value")}
        </div>
        <div>
          <label className={label} htmlFor="cp-desc">Description (optional)</label>
          <input id="cp-desc" value={f.description ?? ""} onChange={(e) => set("description", e.target.value)} placeholder="e.g. Diwali offer" className={input} />
        </div>
        <div>
          <label className={label} htmlFor="cp-max">Total uses (empty = no limit)</label>
          <input id="cp-max" type="number" min={1} value={f.maxUses ?? ""} onChange={(e) => set("maxUses", e.target.value ? Number(e.target.value) : null)} className={input} />
        </div>
        <div>
          <label className={label} htmlFor="cp-per">Uses per student</label>
          <input id="cp-per" type="number" min={1} max={100} value={f.maxUsesPerStudent} onChange={(e) => set("maxUsesPerStudent", Number(e.target.value) || 1)} className={input} />
        </div>
        <div>
          <label className={label} htmlFor="cp-from">Starts (optional)</label>
          <input id="cp-from" type="date" value={f.startsAt ?? ""} onChange={(e) => set("startsAt", e.target.value || null)} className={input} />
        </div>
        <div>
          <label className={label} htmlFor="cp-to">Ends (optional)</label>
          <input id="cp-to" type="date" value={f.endsAt ?? ""} onChange={(e) => set("endsAt", e.target.value || null)} className={input} />
          {err("endsAt")}
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-navy-700">
        <input type="checkbox" checked={f.isActive} onChange={(e) => set("isActive", e.target.checked)} className="h-4 w-4 rounded border-navy-300" /> Active (students can use it)
      </label>
      <div className="flex justify-end gap-2 border-t border-navy-100 pt-4">
        <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button onClick={() => void save()} loading={busy}>{initial ? "Save changes" : "Create coupon"}</Button>
      </div>
    </div>
  );
}

/** Discount codes students type on the My Plan page. */
export default function CouponsPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload, setData } = useAsync(() => couponService.list(), []);
  const plans = useAsync(() => adminSubscriptionService.plans(), []);
  const [editing, setEditing] = useState<AdminCoupon | "new" | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const toggleStatus = async (c: AdminCoupon) => {
    if (togglingId === c.id) return;
    const next = !c.isActive;
    setTogglingId(c.id);
    try {
      const res = await couponService.setStatus(c.id, next);
      setData((prev) => (prev ?? []).map((x) => (x.id === c.id ? { ...x, isActive: res.isActive } : x)));
      toast.success(res.isActive ? `${c.code} marked Active` : `${c.code} marked Inactive`);
    } catch (e) {
      toast.error("Couldn't update status", e instanceof Error ? e.message : undefined);
    } finally {
      setTogglingId(null);
    }
  };

  const remove = async (c: AdminCoupon) => {
    const ok = await confirm({ title: `Delete coupon ${c.code}?`, message: c.usedCount ? "It has been used, so it will be switched off instead (kept on past packages)." : "Students can no longer use it.", confirmLabel: c.usedCount ? "Switch off" : "Delete", tone: "danger" });
    if (!ok) return;
    try {
      const r = await couponService.remove(c.id);
      setData((prev) => (r ? (prev ?? []).map((x) => (x.id === r.id ? r : x)) : (prev ?? []).filter((x) => x.id !== c.id)));
      toast.success(r ? "Coupon switched off" : "Coupon deleted");
    } catch (e) {
      toast.error("Couldn't delete", e instanceof Error ? e.message : undefined);
    }
  };

  return (
    <RequirePermission perm="coupons">
      <PageHeader title="Coupons" description="Discount codes students can apply to packages." action={<Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing("new")}>New coupon</Button>} />
      <Card>
        {loading ? (
          <CardSkeleton label="Loading coupons…" lines={5} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : (
          <DataTable
            rows={data ?? []}
            rowKey={(c) => c.id}
            empty={<EmptyState icon={<TicketPercent className="h-5 w-5" />} title="No coupons yet" description="Create one, e.g. NEET20 for 20% off the NEET package." />}
            columns={[
              { key: "c", header: "Code", cell: (c) => <span translate="no" className="font-mono font-semibold tracking-wider text-navy-900">{c.code}</span> },
              { key: "d", header: "Discount", cell: (c) => (c.type === "percent" ? `${c.value}% off` : `${inr(c.value)} off`) },
              { key: "p", header: "Package", cell: (c) => c.planName ?? "Every package" },
              { key: "u", header: "Used", align: "right", cell: (c) => `${c.usedCount}${c.maxUses ? ` / ${c.maxUses}` : ""}` },
              { key: "v", header: "Valid", cell: (c) => (c.endsAt ? `until ${formatDate(c.endsAt)}` : "No end date") },
              {
                key: "s",
                header: "Status",
                cell: (c) => (
                  <StatusToggleButton
                    active={c.isActive}
                    busy={togglingId === c.id}
                    ariaLabel={c.isActive ? `Mark ${c.code} Inactive` : `Mark ${c.code} Active`}
                    onToggle={() => void toggleStatus(c)}
                  />
                ),
              },
              {
                key: "x",
                header: "",
                align: "right",
                cell: (c) => (
                  <div className="flex justify-end gap-1">
                    <button onClick={() => setEditing(c)} className="rounded-lg p-2 text-navy-500 hover:bg-navy-100 hover:text-navy-900" aria-label={`Edit ${c.code}`}>
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => void remove(c)} className="rounded-lg p-2 text-navy-500 hover:bg-danger-50 hover:text-danger-600" aria-label={`Delete ${c.code}`}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Card>
      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "New coupon" : "Edit coupon"} size="lg">
        {editing && (
          <CouponForm
            initial={editing === "new" ? undefined : editing}
            plans={plans.data ?? []}
            onCancel={() => setEditing(null)}
            onSaved={(c) => {
              setData((prev) => (editing === "new" ? [c, ...(prev ?? [])] : (prev ?? []).map((x) => (x.id === c.id ? c : x))));
              setEditing(null);
            }}
          />
        )}
      </Modal>
    </RequirePermission>
  );
}
