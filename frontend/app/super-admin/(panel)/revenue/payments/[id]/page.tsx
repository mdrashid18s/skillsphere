"use client";

import Link from "next/link";
import { ArrowLeft, Calendar, CheckCircle2, Clock, CreditCard, Crown, Mail, Phone, ShieldCheck, UserRound, Webhook } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { formatPaise, revenueService, type PaymentStatus } from "@/services/revenue.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Badge, StudentIdBadge } from "@/components/common/Badge";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { formatDate } from "@/utils/format";
import { useRouteParams } from "@/hooks/useRouteParams";

const STATUS_BADGE: Record<PaymentStatus, { label: string; tone: "success" | "warning" | "danger" | "neutral" }> = {
  success: { label: "Success (Verified)", tone: "success" },
  pending: { label: "Pending", tone: "warning" },
  failed: { label: "Failed", tone: "danger" },
  refunded: { label: "Refunded", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export default function PaymentDetailPage() {
  const { id } = useRouteParams<{ id: string }>();
  const detail = useAsync(() => revenueService.paymentDetail(id), [id]);

  return (
    <RequirePermission perm="revenue">
      <div className="mb-4">
        <Link href="/dashboard/revenue" className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
      </div>

      {detail.loading && !detail.data ? (
        <CardSkeleton label="Loading payment…" lines={8} />
      ) : detail.error || !detail.data ? (
        <ErrorState message={detail.error?.message ?? "Transaction not found."} onRetry={detail.reload} />
      ) : (
        (() => {
          const { payment: p, subscriptions, events, webhooks } = detail.data;
          const st = STATUS_BADGE[p.paymentStatus] ?? STATUS_BADGE.pending;
          return (
            <div className="space-y-4">
              <PageHeader
                title={`Payment · ${formatPaise(p.paymentAmountPaise)}`}
                description={p.purchasedPlan}
                action={<Badge tone={st.tone}>{st.label}</Badge>}
              />

              {/* Top Summary Cards */}
              <div className="grid gap-4 lg:grid-cols-3">
                {/* Student Information */}
                <Card>
                  <CardHeader title="Student Information" />
                  <CardBody className="space-y-2.5 text-sm">
                    <div className="flex items-center gap-2 font-semibold text-navy-900">
                      <UserRound className="h-4 w-4 text-royal-600" />
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span>{p.student.name}</span>
                        <StudentIdBadge id={p.student.code} />
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-navy-600">
                      <Mail className="h-4 w-4 text-navy-400" />
                      <span>{p.student.email}</span>
                    </div>
                    {p.student.phone && (
                      <div className="flex items-center gap-2 text-navy-600">
                        <Phone className="h-4 w-4 text-navy-400" />
                        <span>{p.student.phone}</span>
                      </div>
                    )}
                  </CardBody>
                </Card>

                {/* Plan & Monetary Breakdown */}
                <Card>
                  <CardHeader title="Plan & Amount Breakdown" />
                  <CardBody className="space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-navy-500">Purchased Plan</span>
                      <span className="font-semibold text-navy-900">{p.purchasedPlan}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-navy-500">Original Plan Price</span>
                      <span className="tabular-nums text-navy-700">{formatPaise(p.planPricePaise)}</span>
                    </div>
                    {p.discountPaise > 0 && (
                      <div className="flex justify-between">
                        <span className="text-navy-500">Coupon Discount</span>
                        <span className="tabular-nums text-success-700">-{formatPaise(p.discountPaise)}</span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-navy-100 pt-2">
                      <span className="font-semibold text-navy-900">Amount Paid</span>
                      <span className="font-display text-lg font-bold tabular-nums text-navy-900">{formatPaise(p.paymentAmountPaise)}</span>
                    </div>
                    {p.refundAmountPaise !== null && (
                      <div className="flex justify-between text-danger-700">
                        <span>Refunded</span>
                        <span className="font-semibold tabular-nums">{formatPaise(p.refundAmountPaise)}</span>
                      </div>
                    )}
                  </CardBody>
                </Card>

                {/* Razorpay Metadata */}
                <Card>
                  <CardHeader title="Gateway & Sync Details" />
                  <CardBody className="space-y-2 text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-navy-500">Provider / Method</span>
                      <span className="font-semibold uppercase text-navy-800">
                        {p.provider} {p.paymentMethod ? `· ${p.paymentMethod}` : ""}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-navy-500">Razorpay Order ID</span>
                      <span className="font-mono font-medium text-navy-900">{p.razorpayOrderId ?? "—"}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-navy-500">Razorpay Payment ID</span>
                      <span className="font-mono font-medium text-navy-900">{p.razorpayPaymentId ?? "—"}</span>
                    </div>
                    {p.razorpayRefundId && (
                      <div className="flex justify-between gap-2">
                        <span className="text-navy-500">Razorpay Refund ID</span>
                        <span className="font-mono font-medium text-danger-700">{p.razorpayRefundId}</span>
                      </div>
                    )}
                    <div className="flex justify-between gap-2">
                      <span className="text-navy-500">Transaction Time</span>
                      <span className="text-navy-800">{p.paymentDate ? formatDate(p.paymentDate, { day: "numeric", month: "short", year: "numeric" }) : "—"}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-navy-500">Last Synchronized</span>
                      <span className="text-navy-800">{p.lastSyncedAt ? formatDate(p.lastSyncedAt, { day: "numeric", month: "short", year: "numeric" }) : "Never"}</span>
                    </div>
                    {p.failureReason && (
                      <p className="rounded-lg bg-danger-50 px-2.5 py-1.5 text-danger-800">{p.failureReason}</p>
                    )}
                  </CardBody>
                </Card>
              </div>

              {/* Linked Subscriptions */}
              <Card>
                <CardHeader title={`Linked Subscriptions (${subscriptions.length})`} subtitle="Packages activated or linked to this payment order" />
                <CardBody>
                  {subscriptions.length === 0 ? (
                    <p className="text-sm text-navy-500">No subscription rows attached.</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {subscriptions.map((sub) => (
                        <div key={sub.id} className="flex items-center justify-between gap-3 rounded-xl border border-navy-100 bg-surface/40 p-3.5 text-sm">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <Crown className="h-4 w-4 text-royal-600" />
                              <span className="font-semibold text-navy-900">{sub.planName}</span>
                              <Badge tone={sub.status === "active" ? "success" : sub.status === "pending" ? "warning" : "neutral"}>{sub.status}</Badge>
                            </div>
                            <p className="text-xs text-navy-500">
                              Start: {sub.startsAt ? formatDate(sub.startsAt) : "Not activated"} · Expiry:{" "}
                              {sub.endsAt ? formatDate(sub.endsAt) : "Unlimited validity"}
                            </p>
                          </div>
                          <div className="text-right text-xs text-navy-600">
                            <p className="font-semibold text-navy-900">₹{sub.amount}</p>
                            <p>{sub.testCount === null ? "Unlimited tests" : `${sub.testsLeft ?? 0}/${sub.testCount} left`}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardBody>
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                {/* Transaction Event Timeline */}
                <Card>
                  <CardHeader title="Transaction Timeline" subtitle="Chronological audit trail of state changes & sync checks" />
                  <CardBody>
                    {events.length === 0 ? (
                      <p className="text-sm text-navy-500">No recorded payment events.</p>
                    ) : (
                      <ol className="space-y-3">
                        {events.map((ev) => (
                          <li key={ev.id} className="flex gap-3 rounded-xl border border-navy-100 bg-surface/30 p-3 text-xs">
                            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-royal-50 text-royal-700">
                              <Clock className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-1">
                                <span className="font-semibold text-navy-900">{ev.eventType}</span>
                                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold uppercase text-navy-500 ring-1 ring-navy-100">
                                  {ev.source}
                                </span>
                              </div>
                              <p className="mt-0.5 text-navy-700">{ev.message}</p>
                              {(ev.fromStatus || ev.toStatus) && (
                                <p className="mt-1 text-[11px] text-navy-500">
                                  Status: {ev.fromStatus ?? "—"} → <b>{ev.toStatus ?? "—"}</b>
                                </p>
                              )}
                              {ev.createdAt && <p className="mt-1 text-[11px] text-navy-400">{new Date(ev.createdAt).toLocaleString("en-IN")}</p>}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </CardBody>
                </Card>

                {/* Razorpay Webhook Event History */}
                <Card>
                  <CardHeader title={`Webhook Event History (${webhooks.length})`} subtitle="Signed server-to-server events received from Razorpay" />
                  <CardBody>
                    {webhooks.length === 0 ? (
                      <p className="text-sm text-navy-500">No Razorpay webhooks logged for this order yet.</p>
                    ) : (
                      <ol className="space-y-3">
                        {webhooks.map((w) => (
                          <li key={w.id} className="flex gap-3 rounded-xl border border-navy-100 bg-surface/30 p-3 text-xs">
                            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-navy-100 text-navy-700">
                              <Webhook className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-navy-900">{w.eventType}</span>
                                <div className="flex items-center gap-1.5">
                                  {w.signatureValid && (
                                    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-success-700">
                                      <ShieldCheck className="h-3 w-3" /> Verified
                                    </span>
                                  )}
                                  <Badge tone={w.status === "processed" ? "success" : w.status === "failed" ? "danger" : "neutral"}>{w.status}</Badge>
                                </div>
                              </div>
                              {w.eventId && <p className="font-mono text-[11px] text-navy-500">Event ID: {w.eventId}</p>}
                              {w.errorMessage && <p className="text-danger-600">{w.errorMessage}</p>}
                              {w.processedAt && <p className="text-[11px] text-navy-400">{new Date(w.processedAt).toLocaleString("en-IN")}</p>}
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </CardBody>
                </Card>
              </div>
            </div>
          );
        })()
      )}
    </RequirePermission>
  );
}
