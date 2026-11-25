"use client";

import { track } from "@/utils/tracker";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, CreditCard, Send } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService, inr } from "@/services/subscription.service";
import { useConfirm } from "@/contexts/ConfirmContext";
import { usePrefs } from "@/contexts/PreferencesContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { AccessStatus } from "@/components/subscription/AccessStatus";
import { PlanPicker } from "@/components/subscription/PlanPicker";
import { CardSkeleton, ErrorState, FullPageLoader } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { paymentService } from "@/services/extras.service";
import { payWithRazorpay } from "@/utils/razorpay";

const STEPS = [
  { icon: Send, title: "Choose your exam or class", body: "Pick the plan for the exam or class you are preparing for." },
  { icon: CreditCard, title: "Pay the admin", body: "Complete the payment as shared by the SkillSphere team (UPI or as instructed)." },
  { icon: BadgeCheck, title: "Start your tests", body: "Once approved, the package tests and notes for that exam or class are unlocked." },
];

const ONLINE_STEPS = [
  { icon: Send, title: "Choose your exam or class", body: "Pick the package for the exam or class you are preparing for." },
  { icon: CreditCard, title: "Pay online", body: "UPI, card, net banking or wallet: secure checkout by Razorpay." },
  { icon: BadgeCheck, title: "Start at once", body: "The package tests and notes unlock as soon as the payment goes through." },
];

function Plans() {
  const toast = useToast();
  const confirm = useConfirm();
  const { t, locale } = usePrefs();
  const params = useSearchParams();
  const { data, loading, error, reload, setData } = useAsync(() => subscriptionService.summary(), []);

  return (
    <>
      <PageHeader eyebrow="Plans" title="My plans" description="Free tests to start, then pick a package of tests and notes for the exam or class you are preparing for." />
      {loading && !data ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <CardSkeleton key={i} lines={3} />
          ))}
        </div>
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load your plans."} onRetry={reload} />
      ) : (
        <div className="space-y-10">
          <AccessStatus summary={data} />
          <section>
            <h2 className="mb-1 text-center font-display text-xl font-semibold text-navy-900">Test packages</h2>
            <p className="mb-6 text-center text-sm text-navy-500">Each package gives a set number of tests plus notes for that exam or class.</p>
            <PlanPicker
              plans={data.plans}
              active={data.active}
              pending={data.pending}
              highlightId={params.get("plan")}
              actionLabel={data.onlinePayment ? "Buy now" : "Choose plan"}
              onRequest={async (p) => {
                if (data.onlinePayment) {
                  try {
                    const paid = await payWithRazorpay(await paymentService.checkout(p.id));
                    if (!paid) return;
                    setData(await paymentService.verify(paid));
                    track({ category: "payment", action: "paid", status: "success", label: p.name, data: { planId: p.id, amount: p.price } });
                    toast.success(`${p.name} package activated`, "Payment received. Your tests and notes are unlocked.");
                  } catch (e) {
                    track({ category: "payment", action: "failed", status: "error", label: p.name, error: e instanceof Error ? e.message : undefined });
                    toast.error("Payment not completed", e instanceof Error ? e.message : undefined);
                    reload();
                  }
                  return;
                }
                const ok = await confirm({
                  title: t("confirm.requestPlan.title", { plan: p.name }),
                  message: t("confirm.requestPlan.body", { price: inr(p.price), tests: p.testCount ? (locale === "hi" ? `${p.testCount} टेस्ट + नोट्स` : `${p.testCount} tests + notes`) : locale === "hi" ? "असीमित टेस्ट" : "unlimited tests" }),
                  confirmLabel: t("confirm.requestPlan.ok"),
                });
                if (!ok) return;
                try {
                  setData(await subscriptionService.request(p.id));
                  track({ category: "payment", action: "request", status: "success", label: p.name, data: { planId: p.id, amount: p.price } });
                  toast.success(`${p.name} plan requested`, "Tests unlock as soon as the admin approves it.");
                } catch (e) {
                  toast.error("Couldn't send the request", e instanceof Error ? e.message : undefined);
                }
              }}
            />
          </section>
          <section className="rounded-2xl border border-navy-100 bg-white p-6 shadow-card">
            <h2 className="font-display text-[15px] font-semibold text-navy-900">How it works</h2>
            <ol className="mt-4 grid gap-4 sm:grid-cols-3">
              {(data.onlinePayment ? ONLINE_STEPS : STEPS).map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-navy-900 text-accent-300">
                    <s.icon className="h-[18px] w-[18px]" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-navy-900">
                      {i + 1}. {s.title}
                    </span>
                    <span className="mt-0.5 block text-sm text-navy-500">{s.body}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </>
  );
}

export default function SubscriptionPage() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Plans />
    </Suspense>
  );
}
