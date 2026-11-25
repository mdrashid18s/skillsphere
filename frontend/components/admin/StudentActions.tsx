"use client";

import Link from "next/link";
import { Footprints } from "lucide-react";
import { useState } from "react";
import { Ban, Crown, RotateCcw } from "lucide-react";
import type { AdminStudent } from "@/types/admin";
import type { Plan } from "@/types/subscription";
import { adminSubscriptionService, inr } from "@/services/subscription.service";
import { Button } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { Modal } from "@/components/common/Modal";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";

/** Row actions on the Students table: give a plan directly, suspend / reactivate. */
export function StudentActions({ student, onChanged }: { student: AdminStudent; onChanged: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [planId, setPlanId] = useState("");
  const [days, setDays] = useState("");
  const [saving, setSaving] = useState(false);
  const suspended = student.status === "suspended";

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

  const toggleStatus = async () => {
    const ok = await confirm(
      suspended
        ? { title: `Reactivate ${student.name}?`, message: "They will be able to sign in again.", confirmLabel: "Reactivate" }
        : { title: `Suspend ${student.name}?`, message: "They will be signed out and can't sign in until reactivated.", confirmLabel: "Suspend", tone: "danger" },
    );
    if (!ok) return;
    try {
      await adminSubscriptionService.setStudentStatus(student.id, suspended ? "active" : "suspended");
      toast.success(suspended ? `${student.name} reactivated` : `${student.name} suspended`);
      onChanged();
    } catch (e) {
      toast.error("Couldn't update the student", e instanceof Error ? e.message : undefined);
    }
  };

  const plan = plans?.find((p) => p.id === planId);

  return (
    <div className="flex justify-end gap-1">
      <button onClick={() => void openGrant()} className="grid h-8 w-8 place-items-center rounded-lg text-navy-400 hover:bg-accent-50 hover:text-accent-700" aria-label={`Give ${student.name} a plan`} title="Give a plan">
        <Crown className="h-4 w-4" />
      </button>
      <button
        onClick={() => void toggleStatus()}
        className={`grid h-8 w-8 place-items-center rounded-lg text-navy-400 ${suspended ? "hover:bg-success-50 hover:text-success-700" : "hover:bg-danger-50 hover:text-danger-600"}`}
        aria-label={suspended ? `Reactivate ${student.name}` : `Suspend ${student.name}`}
        title={suspended ? "Reactivate" : "Suspend"}
      >
        {suspended ? <RotateCcw className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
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
