"use client";

import { track } from "@/utils/tracker";
import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, CreditCard, Send, ShoppingCart } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { AccessStatus } from "@/components/subscription/AccessStatus";
import { PlanPicker } from "@/components/subscription/PlanPicker";
import { CardSkeleton, ErrorState, FullPageLoader } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import type { Plan } from "@/types/subscription";
import { cn } from "@/utils/cn";

const STEPS = [
  { icon: Send, title: "Choose your exam or class", body: "Pick the plan for the exam or class you are preparing for." },
  { icon: CreditCard, title: "Pay the admin", body: "Complete the payment as shared by the SkillSphere team (UPI or as instructed)." },
  { icon: BadgeCheck, title: "Start your tests", body: "Once approved, the package tests and notes for that exam or class are unlocked." },
];

const ONLINE_STEPS = [
  { icon: ShoppingCart, title: "Add to cart", body: "Pick the package for the exam or class you are preparing for and apply a coupon in the cart." },
  { icon: CreditCard, title: "Pay online", body: "UPI, card, net banking or wallet: secure checkout by Razorpay." },
  { icon: BadgeCheck, title: "Start at once", body: "The package tests and notes unlock as soon as the payment goes through." },
];

function Plans() {
  const { profile } = useAuth();
  const currentClass = profile?.currentClass ?? null;
  const targetExam = profile?.targetExam ?? null;
  const toast = useToast();
  const cart = useCart();
  const router = useRouter();
  const params = useSearchParams();
  const { data, loading, error, reload } = useAsync(() => subscriptionService.summary(), []);
  const hasCourse = !!(currentClass || targetExam);
  // ?all=1 (e.g. "Browse packages" in the cart): every class and exam, so any package can be bought.
  // Buying doesn't change what the portal shows: that follows the course chosen in My Profile.
  const showAll = !hasCourse || params.get("all") === "1";
  const setShowAll = (all: boolean) => {
    const url = new URL(window.location.href);
    if (all) url.searchParams.set("all", "1");
    else url.searchParams.delete("all");
    router.replace(`${url.pathname}${url.search}#packages`, { scroll: false });
  };

  const relevantPlans = useMemo(() => {
    if (!data?.plans) return [];
    if (showAll) return data.plans;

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
  }, [data?.plans, currentClass, targetExam, showAll]);

  /** Choosing a package puts it in the cart (replacing another package of the same course) and opens the cart. */
  const addToCart = async (p: Plan) => {
    const replaced = cart.add(p);
    const old = replaced ? data?.plans.find((x) => x.id === replaced) : null;
    toast.success(old ? `${p.name} replaced ${old.name}` : `${p.name} added to cart`, "Apply a coupon and pay from your cart.");
    track({ category: "payment", action: "add_to_cart", status: "success", label: p.name, data: { planId: p.id, amount: p.price } });
    router.push("/cart");
  };

  return (
    <>
      <PageHeader title="My plans" description="Your active packages and the plans for your class or exam." />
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
          <section id="packages" className="scroll-mt-24">
            <div className="mb-4 text-center">
              {hasCourse && (
                <div role="tablist" aria-label="Which packages" className="mb-4 inline-flex max-w-full flex-wrap rounded-xl bg-navy-100/70 p-1">
                  {[
                    { all: false, label: "My course" },
                    { all: true, label: "All packages" },
                  ].map((t) => (
                    <button
                      key={t.label}
                      role="tab"
                      aria-selected={showAll === t.all}
                      onClick={() => setShowAll(t.all)}
                      className={cn(
                        "inline-flex h-9 items-center rounded-lg px-4 text-[13.5px] font-semibold transition-colors",
                        showAll === t.all ? "bg-accent-400 text-white shadow-[0_1px_2px_rgba(16,24,40,0.14)]" : "text-navy-500 hover:bg-white/70 hover:text-navy-900",
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
              <h2 className="font-display text-xl font-bold text-navy-950">
                {hasCourse && !showAll ? `Test Packages for Your Enrolled Course` : hasCourse ? "All test packages" : `Test packages`}
              </h2>
              <p className="mt-1 text-sm text-navy-500 max-w-xl mx-auto">
                {hasCourse && showAll ? (
                  <>
                    Every class and entrance exam. You can buy any of them; your dashboard and tests show the course selected in{" "}
                    <Link href="/profile#courses" className="font-bold text-royal-700 hover:underline">
                      My Profile →
                    </Link>
                  </>
                ) : hasCourse ? (
                  <>
                    Showing 3 tiers (Basic ₹99 · Intermediate ₹149 · Advance ₹249) for{" "}
                    <span className="font-semibold text-navy-800">
                      {[currentClass ? `Class ${currentClass}` : null, targetExam].filter(Boolean).join(" & ")}
                    </span>
                    . Need another course? Manage in{" "}
                    <Link href="/profile#courses" className="font-bold text-royal-700 hover:underline">
                      My Profile →
                    </Link>
                  </>
                ) : (
                  "Each package gives a set number of tests plus notes for that exam or class."
                )}
              </p>
            </div>
            <PlanPicker plans={relevantPlans} active={data.active} pending={data.pending} highlightId={params.get("plan")} actionLabel="Add to cart" onRequest={addToCart} />
          </section>
          <section className="rounded-2xl border border-navy-100 bg-white p-4 shadow-card sm:p-6">
            <h2 className="font-display text-[15px] font-semibold text-navy-900">How it works</h2>
            <ol className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
              {(data.onlinePayment ? ONLINE_STEPS : STEPS).map((s, i) => (
                <li key={s.title} className="flex min-w-0 flex-col gap-2 sm:flex-row sm:gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg icon-chip">
                    <s.icon className="h-[18px] w-[18px]" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-navy-900">
                      {i + 1}. {s.title}
                    </span>
                    <span className="mt-0.5 block text-[13px] text-navy-500 sm:text-sm">{s.body}</span>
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
