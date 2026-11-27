"use client";

import { track } from "@/utils/tracker";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, CreditCard, GraduationCap, Send, TicketPercent, Trophy } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService, inr } from "@/services/subscription.service";
import { useConfirm } from "@/contexts/ConfirmContext";
import { usePrefs } from "@/contexts/PreferencesContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { AccessStatus } from "@/components/subscription/AccessStatus";
import { ReferralCard } from "@/components/profile/ReferralCard";
import { PlanPicker } from "@/components/subscription/PlanPicker";
import { CardSkeleton, ErrorState, FullPageLoader } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import { paymentService } from "@/services/extras.service";
import { couponService } from "@/services/gaps.service";
import type { Plan } from "@/types/subscription";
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
  const { profile } = useAuth();
  const currentClass = profile?.currentClass ?? null;
  const targetExam = profile?.targetExam ?? null;
  const toast = useToast();
  const confirm = useConfirm();
  const { t, locale } = usePrefs();
  const params = useSearchParams();
  const { data, loading, error, reload, setData } = useAsync(() => subscriptionService.summary(), []);
  const [coupon, setCoupon] = useState("");

  const relevantPlans = useMemo(() => {
    if (!data?.plans) return [];
    if (!currentClass && !targetExam) return data.plans;

    const classRegex = currentClass ? new RegExp(`\\bClass ${currentClass}\\b`, "i") : null;
    const targetNorm = targetExam ? targetExam.toLowerCase().trim() : null;
    const targetNoSpace = targetNorm ? targetNorm.replace(/\s+/g, "") : null;

    const filtered = data.plans.filter((p) => {
      const matchClass =
        currentClass &&
        p.category === "class" &&
        (Number(p.classLevel) === Number(currentClass) || (classRegex ? classRegex.test(p.name) : false));

      const nameNorm = p.name.toLowerCase();
      const scopeNorm = (p.scopeName ?? "").toLowerCase();
      const matchExam =
        targetNorm &&
        targetNoSpace &&
        p.category === "entrance" &&
        (nameNorm.includes(targetNorm) ||
          scopeNorm.includes(targetNorm) ||
          nameNorm.replace(/\s+/g, "").includes(targetNoSpace) ||
          scopeNorm.replace(/\s+/g, "").includes(targetNoSpace));

      return matchClass || matchExam;
    });

    return filtered.length > 0 ? filtered : data.plans;
  }, [data?.plans, currentClass, targetExam]);

  /** With a coupon typed in: check it for this package and return the price after it (null = stop). */
  const priceWithCoupon = async (p: Plan): Promise<{ price: number; code?: string } | null> => {
    const code = coupon.trim();
    if (!code) return { price: p.price };
    try {
      const q = await couponService.quote(p.id, code);
      toast.success(`Coupon ${q.code} applied`, `${inr(q.discount)} off: ${p.name} now ${inr(q.finalPrice)}.`);
      return { price: q.finalPrice, code: q.code };
    } catch (e) {
      toast.error("Coupon not applied", e instanceof Error ? e.message : undefined);
      return null;
    }
  };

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
          <ReferralCard />
          <section>
            <div className="mb-4 text-center">
              <h2 className="font-display text-xl font-bold text-navy-950">
                {currentClass || targetExam ? `Test Packages for Your Enrolled Course` : `Test packages`}
              </h2>
              <p className="mt-1 text-sm text-navy-500 max-w-xl mx-auto">
                {currentClass || targetExam ? (
                  <>
                    Showing 3 tiers (Basic ₹99 · Intermediate ₹149 · Advance ₹249) for{" "}
                    <span className="font-semibold text-navy-800">
                      {[currentClass ? `Class ${currentClass}` : null, targetExam].filter(Boolean).join(" & ")}
                    </span>
                    . Need another course? Manage in{" "}
                    <Link href="/profile#courses" className="font-bold text-accent-700 hover:underline">
                      My Profile →
                    </Link>
                  </>
                ) : (
                  "Each package gives a set number of tests plus notes for that exam or class."
                )}
              </p>
            </div>
            <div className="mx-auto mb-6 flex max-w-md items-center gap-2 rounded-2xl border border-dashed border-accent-300 bg-accent-50/60 p-2 pl-3">
              <TicketPercent className="h-4 w-4 shrink-0 text-accent-600" />
              <input
                value={coupon}
                onChange={(e) => setCoupon(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40))}
                placeholder="Have a coupon code? Type it here"
                aria-label="Coupon code"
                className="min-w-0 flex-1 bg-transparent text-sm font-semibold tracking-wider text-navy-900 outline-none placeholder:font-normal placeholder:tracking-normal placeholder:text-navy-400"
              />
              {coupon && <span className="shrink-0 text-xs text-navy-500">applied when you choose a package</span>}
            </div>
            <PlanPicker
              plans={relevantPlans}
              active={data.active}
              pending={data.pending}
              highlightId={params.get("plan")}
              actionLabel={data.onlinePayment ? "Buy now" : "Choose plan"}
              onRequest={async (p) => {
                const offer = await priceWithCoupon(p);
                if (!offer) return;
                if (data.onlinePayment) {
                  try {
                    const order = await paymentService.checkout(p.id, offer.code);
                    if ("free" in order) {
                      setData(await subscriptionService.summary());
                      toast.success(`${p.name} package activated`, "Free with your coupon. Your tests are unlocked.");
                      return;
                    }
                    const paid = await payWithRazorpay(order);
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
                  message: t("confirm.requestPlan.body", { price: offer.code ? `${inr(offer.price)} (coupon ${offer.code})` : inr(p.price), tests: p.testCount ? (locale === "hi" ? `${p.testCount} टेस्ट + नोट्स` : `${p.testCount} tests + notes`) : locale === "hi" ? "असीमित टेस्ट" : "unlimited tests" }),
                  confirmLabel: t("confirm.requestPlan.ok"),
                });
                if (!ok) return;
                try {
                  setData(await subscriptionService.request(p.id, offer.code));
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
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg icon-chip">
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
