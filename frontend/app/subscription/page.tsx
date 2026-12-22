"use client";

import { track } from "@/utils/tracker";
import { Suspense, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BadgeCheck, CreditCard, Send, ShoppingCart } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { AccessStatus } from "@/components/subscription/AccessStatus";
import { PlanPicker } from "@/components/subscription/PlanPicker";
import { PurchasesCard } from "@/components/profile/PurchasesCard";
import { CardSkeleton, ErrorState, FullPageLoader } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import type { Plan } from "@/types/subscription";
import { cn } from "@/utils/cn";

const STEPS = [
  { icon: Send, title: "Choose a plan", body: "Pick a package" },
  { icon: CreditCard, title: "Pay the admin", body: "UPI or as told" },
  { icon: BadgeCheck, title: "Start tests", body: "Unlocks on approval" },
];

const ONLINE_STEPS = [
  { icon: ShoppingCart, title: "Add to cart", body: "Pick a package" },
  { icon: CreditCard, title: "Pay online", body: "UPI, card, wallet" },
  { icon: BadgeCheck, title: "Start tests", body: "Unlocks on payment" },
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
      <PageHeader title="My plans" description="Packages and plans" />
      {loading && !data ? (
        <CardSkeleton label="Loading your plans…" />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load your plans."} onRetry={reload} />
      ) : (
        <div className="space-y-4 sm:space-y-6">
          <AccessStatus summary={data} />
          <section id="packages" className="scroll-mt-24">
            {/* Heading and "For Class 1" on the left, the My course / All packages switch on the right. */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <div className="min-w-0">
                <h2 className="truncate font-display text-[17px] font-bold text-navy-950 sm:text-lg">
                  {hasCourse && !showAll ? "Your course packages" : hasCourse ? "All test packages" : `Test packages`}
                </h2>
                <p className="truncate text-[13px] text-navy-500">
                  {hasCourse && showAll ? (
                    "Every class and exam"
                  ) : hasCourse ? (
                    <>
                      For{" "}
                      <span className="font-semibold text-navy-800">
                        {[currentClass ? `Class ${currentClass}` : null, targetExam].filter(Boolean).join(" & ")}
                      </span>
                    </>
                  ) : (
                    "Tests & solutions"
                  )}
                </p>
              </div>
              {hasCourse && (
                <div role="tablist" aria-label="Which packages" className="inline-flex max-w-full shrink-0 rounded-xl bg-navy-100/70 p-1">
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
                        "inline-flex h-8 items-center rounded-lg px-3 text-[12.5px] font-semibold transition-colors",
                        showAll === t.all ? "bg-accent-400 text-white shadow-[0_1px_2px_rgba(16,24,40,0.14)]" : "text-navy-500 hover:bg-white/70 hover:text-navy-900",
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <PlanPicker plans={relevantPlans} active={data.active} pending={data.pending} highlightId={params.get("plan")} actionLabel="Add to cart" onRequest={addToCart} />
          </section>
          {/* How it works: three steps in one row on every screen. */}
          <section className="rounded-2xl border border-navy-100 bg-white p-3 shadow-card sm:p-4">
            <h2 className="font-display text-[14px] font-semibold text-navy-900 sm:text-[15px]">How it works</h2>
            <ol className="mt-2.5 grid grid-cols-3 gap-2 sm:gap-4">
              {(data.onlinePayment ? ONLINE_STEPS : STEPS).map((s, i) => (
                <li key={s.title} className="flex min-w-0 flex-col items-center gap-1.5 text-center sm:flex-row sm:items-start sm:gap-3 sm:text-left">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg icon-chip sm:h-9 sm:w-9">
                    <s.icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[12.5px] font-semibold leading-tight text-navy-900 sm:text-sm">
                      {i + 1}. {s.title}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-snug text-navy-500 sm:text-[13px]">{s.body}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <PurchasesCard active={data.active} />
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
