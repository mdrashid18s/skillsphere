"use client";

import { useState } from "react";
import { Crown } from "lucide-react";
import type { AdminStudent } from "@/types/admin";
import type { Plan } from "@/types/subscription";
import { adminSubscriptionService, inr } from "@/services/subscription.service";
import { Button } from "@/components/common/Button";
import { PlanCount } from "@/components/admin/PlanCount";
import { Field } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";

/**
 * Row action on the Students table: give a plan directly when a student paid offline.
 * `showStatus`: the button is the student's plan count (see PlanCount).
 */
export function StudentActions({ student, onChanged, showStatus = false }: { student: AdminStudent; onChanged: () => void; showStatus?: boolean }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [planId, setPlanId] = useState("");
  const [days, setDays] = useState("");
  const [saving, setSaving] = useState(false);

  const openGrant = async () => {
    setOpen(true);
    try {
      const list = await adminSubscriptionService.plans();
      setPlans(list);
      setPlanId(list[0]?.id ?? "");
    } catch {
      setPlans([]);
    }
  };

  const plan = plans?.find((p) => p.id === planId);

  return (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={() => void openGrant()}
        className={showStatus ? "rounded-lg px-2 py-1.5 transition hover:bg-accent-50" : "grid h-8 w-8 place-items-center rounded-lg text-navy-400 transition hover:bg-accent-50 hover:text-royal-700"}
        aria-label={`Give ${student.name} a plan`}
        title={showStatus ? undefined : "Give a plan"}
      >
        {showStatus ? <PlanCount plans={(student.plans ?? []).map((p) => p.planName)} pending={student.pendingPlans ?? []} /> : <Crown className="h-4 w-4" />}
      </button>

      <Modal open={open} onClose={() => !saving && setOpen(false)} locked={saving} title={`Give ${student.name} a plan`} description="Use this when the student has paid offline. A second package adds more tests.">
        {!plans ? (
          <p className="py-6 text-center text-sm text-navy-500">Loading plans…</p>
        ) : !plans.length ? (
          <p className="py-6 text-center text-sm text-navy-500">Create a plan on the Subscriptions page first.</p>
        ) : (
          <form
            className="space-y-4 text-left"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!(await confirm({ title: `Give ${student.name} the ${plan?.name ?? "selected"} plan?`, message: `${plan?.testCount ? `${plan.testCount} tests` : "Unlimited tests"} + notes for ${plan?.name ?? ""}${days ? `, valid ${days} days` : ""}. Use this when they have paid offline.`, confirmLabel: "Give plan" }))) return;
              setSaving(true);
              try {
                await adminSubscriptionService.grant(student.id, planId, days ? Number(days) : undefined);
                toast.success(`${plan?.name ?? "Plan"} given to ${student.name}`);
                setOpen(false);
                onChanged();
              } catch (err) {
                toast.error("Couldn't give the plan", err instanceof Error ? err.message : undefined);
              } finally {
                setSaving(false);
              }
            }}
          >
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-navy-800">Plan</span>
              <select value={planId} onChange={(e) => setPlanId(e.target.value)} className="h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-900">
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {inr(p.price)} · {p.testCount ? `${p.testCount} tests` : "unlimited"}
                  </option>
                ))}
              </select>
            </label>
            <Field label="Validity in days (optional)" type="number" min={1} max={1825} placeholder={plan?.durationDays ? String(plan.durationDays) : "No expiry"} hint="Leave empty to use the package's own validity." value={days} onChange={(e) => setDays(e.target.value)} />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Give plan
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
