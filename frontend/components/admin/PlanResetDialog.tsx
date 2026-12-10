"use client";

import { ArrowRight, CheckCircle2, Minus, Plus } from "lucide-react";
import { inr } from "@/services/subscription.service";
import type { PlanResetPreview } from "@/types/subscription";
import { Modal } from "@/components/common/Modal";
import { Button } from "@/components/common/Button";
import { cn } from "@/utils/cn";

/**
 * The "Reset" popup on the Plans page. Already on the defaults → a short note. Otherwise each plan
 * whose price (or tests, features…) differs, as "current → default", plus plans that would be added
 * or removed, and a button to reset.
 */
export function PlanResetDialog({
  preview,
  onClose,
  onConfirm,
  resetting,
}: {
  preview: PlanResetPreview | null;
  onClose: () => void;
  onConfirm: () => void;
  resetting: boolean;
}) {
  if (preview?.isDefault) {
    return (
      <Modal open onClose={onClose} title="Plans are already on default" size="sm" footer={<Button onClick={onClose}>OK</Button>}>
        <div className="flex items-start gap-3 rounded-xl bg-success-50 p-4 text-sm text-success-800">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success-600" />
          <p>Every plan already has its default price, tests and features. There is nothing to reset.</p>
        </div>
      </Modal>
    );
  }

  const { changed = [], added = [], removed = [] } = preview ?? {};
  const priceChanges = changed.filter((c) => c.priceFrom !== c.priceTo).length;

  return (
    <Modal
      open={preview !== null}
      onClose={onClose}
      locked={resetting}
      size="lg"
      title="Reset plans to default?"
      description={`${changed.length} plan${changed.length === 1 ? "" : "s"} will change${priceChanges ? `, ${priceChanges} with a new price` : ""}. Students' existing plans are not affected.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={resetting}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={resetting}>
            Reset to default
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {changed.length > 0 && (
          <div className="overflow-hidden rounded-xl border border-navy-100">
            <table className="w-full text-sm">
              <thead className="bg-navy-50/70 text-left text-[11px] font-bold uppercase tracking-wider text-navy-500">
                <tr>
                  <th className="px-4 py-2.5">Plan</th>
                  <th className="px-4 py-2.5 text-right">Current price</th>
                  <th className="w-6 px-0 py-2.5" aria-hidden />
                  <th className="px-4 py-2.5">Default price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {changed.map((c) => {
                  const diff = c.priceTo - c.priceFrom;
                  return (
                    <tr key={c.id}>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-navy-900">{c.name}</p>
                        {c.otherChanges.length > 0 && <p className="mt-0.5 text-xs text-navy-500">Also resets: {c.otherChanges.join(" · ")}</p>}
                      </td>
                      <td className={cn("px-4 py-2.5 text-right tabular-nums", diff ? "text-navy-500 line-through decoration-navy-300" : "text-navy-700")}>{inr(c.priceFrom)}</td>
                      <td className="px-0 py-2.5 text-navy-300">
                        <ArrowRight className="h-4 w-4" />
                      </td>
                      <td className="px-4 py-2.5 tabular-nums">
                        <span className="font-semibold text-navy-900">{inr(c.priceTo)}</span>
                        {diff !== 0 ? (
                          <span className={cn("ml-2 rounded-md px-1.5 py-0.5 text-xs font-semibold", diff < 0 ? "bg-danger-50 text-danger-700" : "bg-success-50 text-success-700")}>
                            {diff > 0 ? "+" : "−"}
                            {inr(Math.abs(diff))}
                          </span>
                        ) : (
                          <span className="ml-2 text-xs text-navy-400">same</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {added.length > 0 && (
          <PlanNames icon={<Plus className="h-3.5 w-3.5" />} tone="text-success-700 bg-success-50" title={`${added.length} default plan${added.length === 1 ? "" : "s"} will be added`} plans={added} />
        )}
        {removed.length > 0 && (
          <PlanNames icon={<Minus className="h-3.5 w-3.5" />} tone="text-danger-700 bg-danger-50" title={`${removed.length} extra plan${removed.length === 1 ? "" : "s"} will be removed`} plans={removed} />
        )}
      </div>
    </Modal>
  );
}

function PlanNames({ icon, tone, title, plans }: { icon: React.ReactNode; tone: string; title: string; plans: Array<{ name: string; price: number }> }) {
  return (
    <div>
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-navy-800">
        <span className={cn("grid h-5 w-5 place-items-center rounded-md", tone)}>{icon}</span>
        {title}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {plans.map((p) => (
          <span key={p.name} className="rounded-lg border border-navy-100 bg-white px-2.5 py-1 text-xs text-navy-700">
            {p.name} · <span className="tabular-nums">{inr(p.price)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
