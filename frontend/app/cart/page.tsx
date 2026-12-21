"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BadgeCheck, Check, FileText, GraduationCap, Lock, Plus, ShieldCheck, ShoppingCart, TicketPercent, Trash2, Trophy, X } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { useCart } from "@/contexts/CartContext";
import { useToast } from "@/contexts/ToastContext";
import { subscriptionService, inr } from "@/services/subscription.service";
import { paymentService } from "@/services/extras.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Button, ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { PaymentResultModal, type PaymentResult } from "@/components/subscription/PaymentResultModal";
import { PaymentFailedError, payWithRazorpay } from "@/utils/razorpay";
import { track } from "@/utils/tracker";
import type { CartQuote, Plan } from "@/types/subscription";
import { cn } from "@/utils/cn";

/**
 * /cart — the packages the student will buy together. A coupon can be applied (the server puts it on the
 * package it helps most); the total is always priced by the server. One Razorpay payment covers the cart;
 * the result (success or failure) is shown in its own screen.
 */
export default function CartPage() {
  const cart = useCart();
  const toast = useToast();
  const { data: summary, loading, error, reload, setData } = useAsync(() => subscriptionService.summary(), []);

  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [pricing, setPricing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [result, setResult] = useState<PaymentResult | null>(null);

  // Cart items with their package details; packages that are gone (or already owned) are left out.
  const plans = useMemo(() => {
    if (!summary) return [];
    return cart.items.map((i) => summary.plans.find((p) => p.id === i.planId)).filter((p): p is Plan => !!p);
  }, [cart.items, summary]);
  const ids = plans.map((p) => p.id);
  const idsKey = ids.join(",");

  // Back from Razorpay's redirect after a failed payment (PAYMENT_CANCEL_URL ?payment=failed&reason=…).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("payment") !== "failed") return;
    setResult({ kind: "failed", amount: 0, packages: [], reason: q.get("reason") || "The payment could not be completed.", paymentId: q.get("paymentId") ?? undefined });
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  // Drop packages that no longer exist or that the student already has.
  useEffect(() => {
    if (!summary) return;
    for (const i of cart.items) {
      const plan = summary.plans.find((p) => p.id === i.planId);
      const owned = plan && summary.active.some((s) => (plan.classId ? s.classId === plan.classId : s.examId === plan.examId));
      if (!plan || owned) cart.remove(i.planId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary]);

  // Price the cart on the server whenever its packages or the coupon change.
  useEffect(() => {
    if (!ids.length) return setQuote(null);
    let cancelled = false;
    setPricing(true);
    setQuoteError(null);
    paymentService
      .quoteCart(ids, coupon ?? undefined)
      .then((q) => !cancelled && setQuote(q))
      .catch((e: unknown) => {
        if (cancelled) return;
        const msg = e instanceof Error ? e.message : "Couldn’t price your cart.";
        if (coupon) {
          // The coupon no longer fits this cart: drop it and price without it.
          setCouponError(msg);
          setCoupon(null);
        } else setQuoteError(msg);
      })
      .finally(() => !cancelled && setPricing(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, coupon]);

  const applyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) return;
    setCouponError(null);
    setPricing(true);
    try {
      const q = await paymentService.quoteCart(ids, code);
      setQuote(q);
      setCoupon(code);
      toast.success(`Coupon ${q.coupon?.code ?? code} applied`, `You save ${inr(q.discount)}.`);
    } catch (e) {
      setCouponError(e instanceof Error ? e.message : "This coupon code is not valid.");
    } finally {
      setPricing(false);
    }
  };
  const removeCoupon = () => {
    setCoupon(null);
    setCouponInput("");
    setCouponError(null);
  };

  const names = plans.map((p) => p.name);
  const total = quote?.total ?? plans.reduce((n, p) => n + p.price, 0);

  const pay = async () => {
    if (!ids.length || paying) return;
    setPaying(true);
    let orderId: string | null = null;
    try {
      const order = await paymentService.checkoutCart(ids, coupon ?? undefined);
      if ("free" in order) {
        cart.clear();
        setData(await subscriptionService.summary());
        setResult({ kind: "success", amount: 0, packages: names, free: true, receiptId: order.subscriptionIds[0] });
        return;
      }
      orderId = order.orderId;
      const paid = await payWithRazorpay(order);
      if (!paid) {
        // Closed the payment window: nothing was paid.
        void paymentService.cancel(order.orderId, "Payment window closed").catch(() => undefined);
        toast.info("Payment cancelled", "Your cart is saved. Pay whenever you are ready.");
        return;
      }
      try {
        setData(await paymentService.verify(paid));
      } catch (e) {
        setResult({ kind: "failed", amount: total, packages: names, paymentId: paid.paymentId, reason: e instanceof Error ? e.message : "We couldn’t confirm your payment." });
        return;
      }
      cart.clear();
      track({ category: "payment", action: "paid", status: "success", label: names.join(", "), data: { planIds: ids, amount: total } });
      setResult({ kind: "success", amount: total, packages: names, paymentId: paid.paymentId, receiptId: order.subscriptionIds?.[0] ?? order.subscriptionId, returnUrl: order.returnUrl });
    } catch (e) {
      const reason = e instanceof Error ? e.message : "The payment could not be completed.";
      if (orderId) void paymentService.cancel(orderId, reason).catch(() => undefined);
      track({ category: "payment", action: "failed", status: "error", label: names.join(", "), error: reason });
      setResult({ kind: "failed", amount: total, packages: names, reason, paymentId: e instanceof PaymentFailedError ? e.paymentId : undefined });
      reload();
    } finally {
      setPaying(false);
    }
  };

  // Manual flow (online payment off): send a request per package; the admin activates after payment.
  const request = async () => {
    setPaying(true);
    try {
      for (const p of plans) setData(await subscriptionService.request(p.id, quote?.coupon?.planId === p.id ? (coupon ?? undefined) : undefined));
      cart.clear();
      toast.success("Request sent", "Your packages unlock as soon as the admin confirms the payment.");
    } catch (e) {
      toast.error("Couldn’t send the request", e instanceof Error ? e.message : undefined);
    } finally {
      setPaying(false);
    }
  };

  return (
    <>
      <PageHeader title="Cart" description="Review and pay" />
      <Link href="/subscription?all=1#packages" className="-mt-2 mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" /> Continue choosing packages
      </Link>

      {loading && !summary ? (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <CardSkeleton lines={4} />
          <CardSkeleton lines={6} />
        </div>
      ) : error || !summary ? (
        <ErrorState message={error?.message ?? "Couldn’t load your cart."} onRetry={reload} />
      ) : !plans.length ? (
        <div className="no-hover rounded-2xl border border-navy-100 bg-white px-5 py-10 text-center shadow-card">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-royal-50 text-royal-700 ring-1 ring-inset ring-royal-100">
            <ShoppingCart className="h-6 w-6" />
          </span>
          <h2 className="mt-4 font-display text-[18px] font-semibold text-navy-900">Your cart is empty</h2>
          <p className="mx-auto mt-1 max-w-sm text-[14px] text-navy-500">Add a package</p>
          <ButtonLink href="/subscription?all=1#packages" className="mt-5" leftIcon={<Plus />}>
            Browse packages
          </ButtonLink>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Packages */}
          <section className="space-y-3">
            <p className="text-[13px] font-medium text-navy-500">
              {plans.length} {plans.length === 1 ? "package" : "packages"} in your cart
            </p>
            {plans.map((p) => {
              const line = quote?.items.find((i) => i.planId === p.id);
              const Icon = p.category === "class" ? GraduationCap : Trophy;
              return (
                <article key={p.id} className="no-hover flex gap-4 rounded-2xl border border-navy-100 bg-white p-4 shadow-card sm:p-5">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-royal-50 text-royal-700 ring-1 ring-inset ring-royal-100">
                    <Icon className="h-[22px] w-[22px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                      <div className="min-w-0">
                        <h3 className="font-display text-[16px] font-semibold text-navy-900">{p.name}</h3>
                        <p className="text-[13px] text-navy-500">{p.scopeName ?? (p.category === "class" ? "Class" : "Entrance exam")}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-display text-[18px] font-bold tabular-nums text-navy-900">{inr(line?.finalPrice ?? p.price)}</p>
                        {line && line.discount > 0 && <p className="text-[12px] tabular-nums text-navy-400 line-through">{inr(line.listPrice)}</p>}
                      </div>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-2 py-0.5 text-[12px] font-medium text-navy-700 ring-1 ring-inset ring-navy-100">
                        <FileText className="h-3 w-3" /> {p.testCount ? `${p.testCount} tests` : "Unlimited tests"}
                      </span>
                      {p.durationDays && <span className="rounded-full bg-navy-50 px-2 py-0.5 text-[12px] font-medium text-navy-700 ring-1 ring-inset ring-navy-100">{p.durationDays} days</span>}
                      {line && line.discount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-success-50 px-2 py-0.5 text-[12px] font-semibold text-success-700 ring-1 ring-inset ring-success-500/20">
                          <TicketPercent className="h-3 w-3" /> Coupon −{inr(line.discount)}
                        </span>
                      )}
                    </div>
                    {p.features.length > 0 && (
                      <ul className="mt-3 grid gap-1 sm:grid-cols-2">
                        {p.features.slice(0, 4).map((f) => (
                          <li key={f} className="flex items-center gap-1.5 text-[12.5px] text-navy-600">
                            <Check className="h-3.5 w-3.5 shrink-0 text-success-600" /> <span className="truncate">{f}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <button
                      type="button"
                      onClick={() => cart.remove(p.id)}
                      disabled={paying}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 -ml-2 text-[12.5px] font-medium text-navy-500 transition-colors hover:bg-danger-50 hover:text-danger-700 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                </article>
              );
            })}
            <Link href="/subscription?all=1#packages" className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-navy-200 bg-white/60 px-4 py-3.5 text-[13.5px] font-medium text-navy-600 transition-colors hover:border-royal-300 hover:bg-royal-50/50 hover:text-royal-700">
              <Plus className="h-4 w-4" /> Add another package
            </Link>
          </section>

          {/* Order summary */}
          <aside className="no-hover space-y-4 rounded-2xl border border-navy-100 bg-white p-5 shadow-card lg:sticky lg:top-24">
            <h2 className="font-display text-[16px] font-semibold text-navy-900">Order summary</h2>

            {/* Coupon */}
            <div>
              {coupon && quote?.coupon ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-success-300 bg-success-50/70 px-3.5 py-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <BadgeCheck className="h-4 w-4 shrink-0 text-success-600" />
                    <span className="min-w-0">
                      <span className="block font-mono text-[13px] font-semibold tracking-wider text-navy-900">{quote.coupon.code}</span>
                      <span className="block truncate text-[12px] text-success-700">You save {inr(quote.discount)}</span>
                    </span>
                  </span>
                  <button type="button" onClick={removeCoupon} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-navy-400 hover:bg-white hover:text-navy-800" aria-label="Remove coupon">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <label htmlFor="coupon" className="text-[12px] font-semibold uppercase tracking-[0.08em] text-navy-500">
                    Coupon code
                  </label>
                  <div className={cn("mt-1.5 flex items-center gap-2 rounded-xl border bg-white p-1.5 pl-3 transition focus-within:ring-2 focus-within:ring-royal-500/40", couponError ? "border-danger-300" : "border-navy-200")}>
                    <TicketPercent className="h-4 w-4 shrink-0 text-royal-600" />
                    <input
                      id="coupon"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 40));
                        setCouponError(null);
                      }}
                      onKeyDown={(e) => e.key === "Enter" && void applyCoupon()}
                      placeholder="Enter code"
                      className="min-w-0 flex-1 bg-transparent font-mono text-[13.5px] font-semibold tracking-wider text-navy-900 outline-none placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-navy-400"
                    />
                    <Button size="sm" variant="secondary" onClick={() => void applyCoupon()} disabled={!couponInput.trim() || pricing || paying}>
                      Apply
                    </Button>
                  </div>
                  {couponError && <p className="mt-1.5 text-[12.5px] text-danger-600">{couponError}</p>}
                </>
              )}
            </div>

            {/* Totals */}
            <dl className={cn("space-y-2 border-t border-navy-100 pt-4 text-[14px] transition-opacity", pricing && "opacity-60")}>
              <div className="flex justify-between">
                <dt className="text-navy-500">
                  Subtotal ({plans.length} {plans.length === 1 ? "package" : "packages"})
                </dt>
                <dd className="tabular-nums text-navy-800">{inr(quote?.subtotal ?? plans.reduce((n, p) => n + p.price, 0))}</dd>
              </div>
              {!!quote?.discount && (
                <div className="flex justify-between">
                  <dt className="text-success-700">Coupon discount</dt>
                  <dd className="tabular-nums font-medium text-success-700">−{inr(quote.discount)}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-navy-100 pt-3">
                <dt className="font-semibold text-navy-900">Total</dt>
                <dd className="font-display text-[24px] font-bold tracking-[-0.02em] tabular-nums text-navy-900">{inr(total)}</dd>
              </div>
            </dl>

            {quoteError && <p className="rounded-xl bg-danger-50 px-3.5 py-2.5 text-[13px] text-danger-700 ring-1 ring-inset ring-danger-100">{quoteError}</p>}

            {summary.onlinePayment ? (
              <Button size="lg" className="w-full" onClick={() => void pay()} loading={paying} disabled={pricing || !!quoteError} leftIcon={<Lock />}>
                {total === 0 ? "Activate for free" : `Pay ${inr(total)}`}
              </Button>
            ) : (
              <Button size="lg" className="w-full" onClick={() => void request()} loading={paying} disabled={pricing || !!quoteError}>
                Send request
              </Button>
            )}

            <p className="flex items-start gap-2 text-[12px] leading-relaxed text-navy-500">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success-600" />
              {summary.onlinePayment
                ? "Secure checkout by Razorpay: UPI, cards, net banking and wallets. Your packages unlock the moment the payment goes through."
                : "Online payment is not on yet. Send a request and the packages unlock once the admin confirms your payment."}
            </p>
          </aside>
        </div>
      )}

      <PaymentResultModal
        result={result}
        onClose={() => setResult(null)}
        onRetry={() => {
          setResult(null);
          void pay();
        }}
      />
    </>
  );
}
