"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Check, Download, FileText, PlayCircle, Receipt as ReceiptIcon, UserRound } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAsync } from "@/hooks/useAsync";
import { paymentService } from "@/services/extras.service";
import { inr } from "@/services/subscription.service";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { greetingName } from "@/utils/format";

/**
 * /thank-you?receipt=<id> — shown after a successful purchase: a thank-you, what was unlocked,
 * the payment at a glance, the receipt to download, and the next steps.
 */
export default function ThankYouPage() {
  return (
    <Suspense fallback={null}>
      <ThankYou />
    </Suspense>
  );
}

function ThankYou() {
  const id = useSearchParams().get("receipt") ?? "";
  const { user } = useAuth();
  const { data: r, loading, error, reload } = useAsync(() => (id ? paymentService.receipt(id) : Promise.reject(new Error("No receipt to show."))), [id]);
  const name = greetingName(user?.name ?? "") || "there";
  const when = r?.issuedAt ? new Date(r.issuedAt).toLocaleString("en-IN", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";

  return (
    // Sized to fit one screen on desktop: a short banner, then the order beside the receipt and next steps.
    <div className="w-full">
      {loading ? (
        <CardSkeleton lines={8} />
      ) : error || !r ? (
        <ErrorState message={error?.message ?? "Couldn’t load your order."} onRetry={reload} />
      ) : (
        <div className="space-y-4">
          {/* Thank-you banner */}
          <section className="no-hover relative overflow-hidden rounded-3xl border border-success-100 bg-gradient-to-b from-success-50 via-white to-white px-6 py-7 text-center shadow-card sm:px-10">
            <motion.span
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 16 }}
              className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-success-600 text-white shadow-[0_12px_28px_-12px_rgba(5,150,105,0.85)]"
            >
              <Check className="h-7 w-7" strokeWidth={3} />
            </motion.span>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
              <h1 className="mt-4 font-display text-[26px] font-bold tracking-[-0.02em] text-navy-900 sm:text-[28px]">Thank you, {name}!</h1>
              <p className="mx-auto mt-1.5 max-w-xl text-[15px] leading-relaxed text-navy-600">
                Your {r.items.length === 1 ? "package is" : "packages are"} active. All the tests and notes are unlocked, so you can start practising right away.
              </p>
              <p className="mt-2 text-[13px] text-navy-500">
                Receipt <span className="font-mono font-semibold text-navy-800">{r.number}</span>
                {when && <> · {when}</>}
              </p>
            </motion.div>
          </section>

          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          {/* Order */}
          <section className="no-hover rounded-2xl border border-navy-100 bg-white shadow-card">
            <div className="flex items-center justify-between gap-3 border-b border-navy-100 px-5 py-4 sm:px-6">
              <h2 className="font-display text-[16px] font-semibold text-navy-900">Your order</h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-50 px-2.5 py-0.5 text-[12px] font-semibold text-success-700 ring-1 ring-inset ring-success-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-success-500" /> Paid
              </span>
            </div>
            <ul className="divide-y divide-navy-100">
              {r.items.map((i) => (
                <li key={i.subscriptionId} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-royal-50 text-royal-700 ring-1 ring-inset ring-royal-100">
                    <FileText className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14.5px] font-semibold text-navy-900">{i.name}</p>
                    <p className="text-[12.5px] text-navy-500">{[i.course, i.tests ? `${i.tests} tests` : "Unlimited tests"].filter(Boolean).join(" · ")}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-display text-[15px] font-bold tabular-nums text-navy-900">{inr(i.amount)}</p>
                    {i.discount > 0 && <p className="text-[12px] tabular-nums text-navy-400 line-through">{inr(i.listPrice)}</p>}
                  </div>
                </li>
              ))}
            </ul>
            <dl className="space-y-1.5 border-t border-navy-100 bg-surface/60 px-5 py-4 text-[13.5px] sm:px-6">
              {r.discount > 0 && (
                <div className="flex justify-between text-success-700">
                  <dt>Coupon discount</dt>
                  <dd className="tabular-nums">−{inr(r.discount)}</dd>
                </div>
              )}
              <div className="flex items-baseline justify-between">
                <dt className="font-semibold text-navy-900">Total paid</dt>
                <dd className="font-display text-[22px] font-bold tabular-nums text-navy-900">{inr(r.total)}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-x-4 text-[12.5px] text-navy-500">
                <span>{r.method}</span>
                {r.paymentId && <span className="font-mono">{r.paymentId}</span>}
              </div>
            </dl>
          </section>

          <div className="space-y-4">
            {/* Receipt */}
            <section className="no-hover rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
              <div className="flex items-start gap-3.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-info-50 text-info-700 ring-1 ring-inset ring-info-100">
                  <ReceiptIcon className="h-[18px] w-[18px]" />
                </span>
                <div>
                  <p className="text-[14.5px] font-semibold text-navy-900">Your receipt</p>
                  <p className="text-[13px] text-navy-500">Download it as a PDF. It’s also saved in My profile with your course.</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-[auto_1fr] gap-2">
                <ButtonLink href={`/receipt/${r.id}`} variant="outline" target="_blank">
                  View
                </ButtonLink>
                <ButtonLink href={`/receipt/${r.id}?print=1`} variant="info" leftIcon={<Download />} target="_blank" className="justify-center">
                  Download receipt
                </ButtonLink>
              </div>
            </section>

            {/* Next steps */}
            <section className="no-hover space-y-2.5 rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
              <p className="text-[14.5px] font-semibold text-navy-900">What’s next?</p>
              <ButtonLink href="/test/start" size="lg" leftIcon={<PlayCircle />} className="w-full justify-center">
                Start a test
              </ButtonLink>
              <ButtonLink href="/subscription#purchases" size="lg" variant="outline" leftIcon={<UserRound />} rightIcon={<ArrowRight />} className="w-full justify-center">
                My plans &amp; receipts
              </ButtonLink>
            </section>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
