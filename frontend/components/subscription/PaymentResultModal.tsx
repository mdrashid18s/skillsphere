"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Copy, Headset, PlayCircle, RotateCcw, X } from "lucide-react";
import { Button, ButtonLink } from "@/components/common/Button";
import { inr } from "@/services/subscription.service";
import { useToast } from "@/contexts/ToastContext";
import { cn } from "@/utils/cn";

export type PaymentResult =
  | { kind: "success"; amount: number; packages: string[]; paymentId?: string; free?: boolean; receiptId?: string; returnUrl?: string }
  | { kind: "failed"; amount: number; packages: string[]; reason: string; paymentId?: string };

/** Where to go after a successful payment: the return page with the receipt; a path when it is on this site. */
function afterPayment(returnUrl: string | undefined, receiptId: string): string {
  try {
    const url = new URL(returnUrl || "/thank-you", window.location.origin);
    url.searchParams.set("receipt", receiptId);
    return url.origin === window.location.origin ? `${url.pathname}${url.search}` : url.toString();
  } catch {
    return `/thank-you?receipt=${encodeURIComponent(receiptId)}`;
  }
}
/**
 * The screen the student sees when Razorpay hands back: a clear success (what was unlocked, the payment id,
 * start a test) or a clear failure (why, that nothing was charged or it will be refunded, try again).
 */
export function PaymentResultModal({ result, onClose, onRetry }: { result: PaymentResult | null; onClose: () => void; onRetry?: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);
  // The page after paying comes from the API's .env (PAYMENT_RETURN_URL), /thank-you when not given.
  const thankYou = result?.kind === "success" && result.receiptId ? afterPayment(result.returnUrl, result.receiptId) : null;

  // After a successful payment, go on to the thank-you page (with the receipt) after a few seconds.
  const [seconds, setSeconds] = useState(5);
  useEffect(() => {
    if (!thankYou) return;
    setSeconds(5);
    const tick = setInterval(() => setSeconds((s) => s - 1), 1000);
    return () => clearInterval(tick);
  }, [thankYou]);
  useEffect(() => {
    if (thankYou && seconds <= 0) {
      onClose();
      if (thankYou.startsWith("/")) router.push(thankYou);
      else window.location.assign(thankYou);
    }
  }, [seconds, thankYou, onClose, router]);

  useEffect(() => {
    if (!result) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    const t = setTimeout(() => panel.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(), 50);
    return () => {
      document.removeEventListener("keydown", k);
      clearTimeout(t);
    };
  }, [result, onClose]);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Payment id copied");
    } catch {
      toast.info("Payment id", text);
    }
  };

  const ok = result?.kind === "success";
  const date = new Date().toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

  return (
    <AnimatePresence>
      {result && (
        <div className="fixed inset-0 z-[130] grid place-items-center p-4">
          <motion.div className="absolute inset-0 bg-navy-950/50 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="pay-title"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-lift"
          >
            <button onClick={onClose} className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-lg text-navy-400 hover:bg-navy-50 hover:text-navy-800" aria-label="Close">
              <X className="h-4 w-4" />
            </button>

            {/* Header band with the status mark */}
            <div className={cn("relative px-6 pb-6 pt-8 text-center", ok ? "bg-gradient-to-b from-success-50 to-white" : "bg-gradient-to-b from-danger-50 to-white")}>
              <motion.span
                initial={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 300, damping: 16, delay: 0.08 }}
                className={cn("relative mx-auto grid h-16 w-16 place-items-center rounded-full text-white", ok ? "bg-success-600 shadow-[0_10px_24px_-10px_rgba(5,150,105,0.8)]" : "bg-danger-600 shadow-[0_10px_24px_-10px_rgba(220,38,38,0.8)]")}
              >
                <span className={cn("absolute inset-0 rounded-full", ok ? "animate-ping bg-success-500/30" : "bg-transparent")} style={{ animationIterationCount: 2 }} aria-hidden />
                {ok ? <Check className="relative h-8 w-8" strokeWidth={3} /> : <X className="relative h-8 w-8" strokeWidth={3} />}
              </motion.span>
              <h2 id="pay-title" className="mt-4 font-display text-[21px] font-bold tracking-[-0.015em] text-navy-900">
                {ok ? (result.kind === "success" && result.free ? "Package activated" : "Payment successful") : "Payment failed"}
              </h2>
              <p className="mx-auto mt-1 max-w-xs text-[13.5px] leading-relaxed text-navy-500">
                {ok
                  ? "Your tests and notes are unlocked. You can start practising right away."
                  : result.kind === "failed"
                    ? result.reason
                    : ""}
              </p>
            </div>

            {/* Receipt */}
            <div className="mx-6 rounded-2xl border border-navy-100 bg-surface/60 px-4 py-3">
              <dl className="space-y-2 text-[13px]">
                {/* Back from Razorpay's redirect, a failure carries no packages or amount: those rows are left out. */}
                {result.packages.length > 0 && (
                  <div className="flex items-start justify-between gap-4">
                    <dt className="shrink-0 text-navy-500">{result.packages.length === 1 ? "Package" : "Packages"}</dt>
                    <dd className="text-right font-semibold text-navy-900">{result.packages.join(", ")}</dd>
                  </div>
                )}
                {(result.kind === "success" || result.amount > 0) && (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-navy-500">Amount</dt>
                    <dd className="font-display text-[15px] font-bold tabular-nums text-navy-900">{inr(result.amount)}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-navy-500">Date</dt>
                  <dd className="text-navy-700">{date}</dd>
                </div>
                {result.paymentId && (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-navy-500">Payment id</dt>
                    <dd>
                      <button type="button" onClick={() => void copy(result.paymentId!)} className="inline-flex items-center gap-1.5 font-mono text-[12px] text-navy-700 hover:text-royal-700" title="Copy">
                        {result.paymentId} <Copy className="h-3 w-3" />
                      </button>
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-navy-500">Status</dt>
                  <dd>
                    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-semibold ring-1 ring-inset", ok ? "bg-success-50 text-success-700 ring-success-500/20" : "bg-danger-50 text-danger-700 ring-danger-500/20")}>
                      <span className={cn("h-1.5 w-1.5 rounded-full", ok ? "bg-success-500" : "bg-danger-500")} /> {ok ? "Paid" : "Not completed"}
                    </span>
                  </dd>
                </div>
              </dl>
            </div>

            {!ok && (
              <p className="mx-6 mt-3 text-[12px] leading-relaxed text-navy-500">
                No money is taken for a failed payment. If your bank shows a deduction, it is reversed automatically within 5–7 working days. Your cart is saved, so you can try again.
              </p>
            )}

            <div className="flex flex-col gap-2 px-6 pb-6 pt-5 sm:flex-row-reverse">
              {ok && thankYou ? (
                <ButtonLink href={thankYou} data-autofocus className="flex-1" rightIcon={<ArrowRight />} onClick={onClose}>
                  Continue{seconds > 0 ? ` (${seconds})` : ""}
                </ButtonLink>
              ) : ok ? (
                <>
                  <ButtonLink href="/test/start" data-autofocus className="flex-1" leftIcon={<PlayCircle />} onClick={onClose}>
                    Start a test
                  </ButtonLink>
                  <ButtonLink href="/subscription" variant="outline" className="flex-1" onClick={onClose}>
                    View my plans
                  </ButtonLink>
                </>
              ) : (
                <>
                  <Button data-autofocus className="flex-1" leftIcon={<RotateCcw />} onClick={onRetry ?? onClose}>
                    Try again
                  </Button>
                  <ButtonLink href="/contact" variant="outline" className="flex-1" leftIcon={<Headset />} onClick={onClose}>
                    Contact support
                  </ButtonLink>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
