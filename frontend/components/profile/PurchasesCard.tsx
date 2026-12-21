"use client";

import Link from "next/link";
import { Download, FileText, GraduationCap, Receipt as ReceiptIcon, ShoppingCart, Trophy } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { paymentService } from "@/services/extras.service";
import { inr } from "@/services/subscription.service";
import type { Subscription } from "@/types/subscription";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { ErrorState, Skeleton } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { cn } from "@/utils/cn";

const shortDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

/**
 * My profile → My courses & receipts: every package the student bought, with its course, whether it is
 * still running (tests left), what was paid, and its receipt to view or download.
 */
export function PurchasesCard({ active }: { active: Subscription[] }) {
  const { data, loading, error, reload } = useAsync(() => paymentService.receipts(), []);
  const activeById = new Map(active.map((s) => [s.id, s]));
  const pager = usePagination(data ?? [], 5);

  return (
    <Card id="purchases" className="no-hover scroll-mt-24 max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none">
      <CardHeader className="max-sm:px-0" title="My courses & receipts" subtitle="Packages and receipts" action={<ReceiptIcon className="h-5 w-5 text-info-600" />} />
      <CardBody className="pt-3 max-sm:px-0 max-sm:pb-0">
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-16 rounded-xl" />
            <Skeleton className="h-16 rounded-xl" />
          </div>
        ) : error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : !data?.length ? (
          <div className="rounded-xl border border-dashed border-navy-200 px-4 py-8 text-center">
            <p className="text-[14px] font-medium text-navy-700">No purchases yet</p>
            <p className="mt-1 text-[13px] text-navy-500">Buy a package</p>
            <ButtonLink href="/subscription" size="sm" variant="outline" className="mt-4" leftIcon={<ShoppingCart />}>
              Browse packages
            </ButtonLink>
          </div>
        ) : (
          <ul className="space-y-1.5 sm:space-y-3">
            {pager.items.map((r) => (
              <li key={r.id} className="rounded-xl border border-navy-100 max-sm:rounded-2xl max-sm:bg-white max-sm:shadow-sm">
                {r.items.map((i, idx) => {
                  const live = activeById.get(i.subscriptionId);
                  const isClass = (i.course ?? "").toLowerCase().startsWith("class");
                  const Icon = isClass ? GraduationCap : Trophy;
                  return (
                    <div key={i.subscriptionId} className={cn("flex items-center gap-3 px-3.5 py-3 sm:gap-3.5 sm:px-4", idx > 0 && "border-t border-navy-100")}>
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-royal-50 text-royal-700 ring-1 ring-inset ring-royal-100">
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words text-[14px] font-semibold leading-snug text-navy-900 sm:truncate">{i.name}</p>
                        <p className="break-words text-[12.5px] text-navy-500 sm:truncate">{[i.course, i.tests ? `${i.tests} tests` : "Unlimited tests"].filter(Boolean).join(" · ")}</p>
                      </div>
                      <span
                        className={cn(
                          "hidden shrink-0 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset sm:inline-flex",
                          r.status !== "paid" ? "bg-navy-50 text-navy-600 ring-navy-200" : live ? "bg-success-50 text-success-700 ring-success-500/20" : "bg-navy-50 text-navy-500 ring-navy-200",
                        )}
                      >
                        {r.status !== "paid" ? "Refunded" : live ? (live.testsLeft === null ? "Active" : `Active · ${live.testsLeft} left`) : "Completed"}
                      </span>
                    </div>
                  );
                })}
                {/* The payment and its receipt */}
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-navy-100 bg-surface/60 px-4 py-2.5">
                  <p className="flex flex-wrap items-center gap-x-2 text-[12.5px] text-navy-500">
                    <FileText className="h-3.5 w-3.5 text-navy-400" />
                    <span className="font-mono text-navy-700">{r.number}</span>
                    <span aria-hidden>·</span>
                    <span>{shortDate(r.issuedAt)}</span>
                    <span aria-hidden>·</span>
                    <span className="font-semibold tabular-nums text-navy-900">{inr(r.total)}</span>
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Link href={`/receipt/${r.id}`} target="_blank" className="rounded-lg px-2.5 py-1 text-[12.5px] font-medium text-royal-700 transition-colors hover:bg-royal-50">
                      View receipt
                    </Link>
                    <Link href={`/receipt/${r.id}?print=1`} target="_blank" className="inline-flex items-center gap-1 rounded-lg bg-info-50 px-2.5 py-1 text-[12.5px] font-semibold text-info-700 ring-1 ring-inset ring-info-200 transition-colors hover:bg-info-100" aria-label={`Download receipt ${r.number}`}>
                      <Download className="h-3.5 w-3.5" /> Download
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardBody>
      {!loading && pager.total > 0 && (
        <PaginationBar
          page={pager.page}
          pageSize={pager.pageSize}
          total={pager.total}
          onPageChange={pager.setPage}
          onPageSizeChange={pager.setPageSize}
          pageSizeOptions={[5, 10, 20]}
        />
      )}
    </Card>
  );
}
