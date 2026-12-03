"use client";

import { Suspense, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { paymentService } from "@/services/extras.service";
import { Button } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { ReceiptDocument } from "@/components/subscription/ReceiptDocument";

/** /receipt/[id] — one payment receipt. "Download PDF" uses the browser's Save as PDF; ?print=1 opens it straight away. */
export default function ReceiptPage() {
  return (
    <Suspense fallback={null}>
      <ReceiptView />
    </Suspense>
  );
}

function ReceiptView() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const { data, loading, error, reload } = useAsync(() => paymentService.receipt(id), [id]);

  useEffect(() => {
    if (!data) return;
    document.title = `Receipt ${data.number}`; // also the suggested PDF file name
    if (params.get("print") === "1") {
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
  }, [data, params]);

  return (
    <main className="min-h-screen bg-surface px-4 py-6 sm:py-10 print:bg-white print:p-0">
      <div className="mx-auto mb-5 flex max-w-[780px] items-center justify-between gap-3 print:hidden">
        <Link href="/profile#purchases" className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-navy-900">
          <ArrowLeft className="h-4 w-4" /> My purchases
        </Link>
        <Button size="sm" leftIcon={<Download />} onClick={() => window.print()} disabled={!data}>
          Download PDF
        </Button>
      </div>
      {loading ? (
        <div className="mx-auto max-w-[780px]">
          <CardSkeleton lines={8} />
        </div>
      ) : error || !data ? (
        <div className="mx-auto max-w-[780px]">
          <ErrorState message={error?.message ?? "Couldn’t load this receipt."} onRetry={reload} />
        </div>
      ) : (
        <ReceiptDocument receipt={data} />
      )}
    </main>
  );
}
