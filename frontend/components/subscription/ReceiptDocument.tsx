import { LogoMark } from "@/components/common/Logo";
import { inr } from "@/services/subscription.service";
import type { Receipt } from "@/types/subscription";
import { cn } from "@/utils/cn";

const STATUS = {
  paid: { label: "Paid", cls: "bg-success-50 text-success-700 ring-success-500/25" },
  refunded: { label: "Refunded", cls: "bg-navy-50 text-navy-600 ring-navy-200" },
  partly_refunded: { label: "Partly refunded", cls: "bg-warning-50 text-warning-700 ring-warning-500/25" },
} as const;

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—");

/**
 * A simple, printable receipt: seller and receipt number on top, billed-to and payment details,
 * the packages with any coupon discount, and the totals. Plain white, prints cleanly to PDF (A4).
 */
export function ReceiptDocument({ receipt: r, className }: { receipt: Receipt; className?: string }) {
  const st = STATUS[r.status];
  return (
    <article className={cn("mx-auto w-full max-w-[780px] rounded-2xl border border-navy-100 bg-white p-6 text-navy-800 shadow-card sm:p-10 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none", className)}>
      {/* Header */}
      <header className="flex flex-col gap-5 border-b border-navy-100 pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-3">
          <LogoMark className="h-12 w-12" />
          <div>
            <p className="font-display text-[20px] font-bold tracking-[-0.01em] text-accent-400">{r.seller?.name ?? "SkillSphere"}</p>
            <div className="mt-0.5 space-y-0.5 text-[12px] text-navy-500">
              {r.seller?.address && <p>{r.seller.address}</p>}
              {(r.seller?.email || r.seller?.phone) && <p>{[r.seller?.email, r.seller?.phone].filter(Boolean).join(" · ")}</p>}
            </div>
          </div>
        </div>
        <div className="sm:text-right">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-navy-500">Payment receipt</p>
          <p className="mt-1 font-mono text-[15px] font-semibold text-navy-900">{r.number}</p>
          <span className={cn("mt-2 inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold ring-1 ring-inset", st.cls)}>{st.label}</span>
        </div>
      </header>

      {/* Parties and payment */}
      <section className="grid gap-6 border-b border-navy-100 py-6 sm:grid-cols-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-navy-500">Billed to</p>
          <p className="mt-1.5 text-[14px] font-semibold text-navy-900">{r.customer?.name}</p>
          <p className="text-[13px] text-navy-600">{r.customer?.email}</p>
          {r.customer?.mobile && <p className="text-[13px] text-navy-600">{r.customer.mobile}</p>}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px] sm:justify-self-end">
          <dt className="text-navy-500">Date</dt>
          <dd className="text-navy-900">{date(r.issuedAt)}</dd>
          <dt className="text-navy-500">Payment method</dt>
          <dd className="text-navy-900">{r.method}</dd>
          {r.paymentId && (
            <>
              <dt className="text-navy-500">Payment id</dt>
              <dd className="font-mono text-[12px] text-navy-900">{r.paymentId}</dd>
            </>
          )}
          {r.orderId && (
            <>
              <dt className="text-navy-500">Order id</dt>
              <dd className="font-mono text-[12px] text-navy-900">{r.orderId}</dd>
            </>
          )}
        </dl>
      </section>

      {/* Items */}
      <section className="py-6">
        <table className="w-full text-[13.5px]">
          <thead>
            <tr className="border-b border-navy-200 text-left text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-500">
              <th className="pb-2.5 font-semibold">Package</th>
              <th className="pb-2.5 text-right font-semibold">Price</th>
              <th className="pb-2.5 text-right font-semibold">Discount</th>
              <th className="pb-2.5 text-right font-semibold">Amount</th>
            </tr>
          </thead>
          <tbody>
            {r.items.map((i) => (
              <tr key={i.subscriptionId} className="border-b border-navy-100 align-top">
                <td className="py-3 pr-4">
                  <p className="font-semibold text-navy-900">{i.name}</p>
                  <p className="text-[12px] text-navy-500">
                    {[i.course, i.tests ? `${i.tests} tests` : "Unlimited tests", i.durationDays ? `${i.durationDays} days` : null].filter(Boolean).join(" · ")}
                  </p>
                  {i.couponCode && <p className="mt-0.5 text-[12px] text-success-700">Coupon {i.couponCode}</p>}
                </td>
                <td className="py-3 text-right tabular-nums">{inr(i.listPrice)}</td>
                <td className="py-3 text-right tabular-nums text-success-700">{i.discount ? `−${inr(i.discount)}` : "—"}</td>
                <td className="py-3 text-right font-semibold tabular-nums text-navy-900">{inr(i.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="ml-auto mt-5 w-full max-w-[280px] space-y-1.5 text-[13.5px]">
          <div className="flex justify-between">
            <dt className="text-navy-500">Subtotal</dt>
            <dd className="tabular-nums">{inr(r.subtotal)}</dd>
          </div>
          {r.discount > 0 && (
            <div className="flex justify-between text-success-700">
              <dt>Discount</dt>
              <dd className="tabular-nums">−{inr(r.discount)}</dd>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-navy-200 pt-2">
            <dt className="font-semibold text-navy-900">Total paid</dt>
            <dd className="font-display text-[20px] font-bold tabular-nums text-navy-900">{inr(r.total)}</dd>
          </div>
          {r.refunded && (
            <div className="flex justify-between text-navy-600">
              <dt>Refunded</dt>
              <dd className="tabular-nums">−{inr(r.refunded)}</dd>
            </div>
          )}
        </dl>
      </section>

      <footer className="border-t border-navy-100 pt-5 text-[12px] leading-relaxed text-navy-500">
        <p>Thank you for learning with {r.seller?.name ?? "SkillSphere"}. This is a computer-generated receipt and does not need a signature.</p>
        <p className="mt-1">Prices are in Indian rupees (₹). For help with this payment, quote the receipt number above{r.seller?.email ? ` and write to ${r.seller.email}` : ""}.</p>
      </footer>
    </article>
  );
}
