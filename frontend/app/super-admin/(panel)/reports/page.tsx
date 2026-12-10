"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Flag, RotateCcw, X } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminReportsService } from "@/services/extras.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { RichText } from "@/components/common/RichText";
import { useToast } from "@/contexts/ToastContext";
import type { QuestionReportItem } from "@/types/admin";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";

const REASON: Record<QuestionReportItem["reason"], string> = {
  wrong_answer: "Correct answer is wrong",
  wrong_options: "Options wrong or repeated",
  typo: "Spelling / typing mistake",
  unclear: "Hard to understand",
  image: "Picture / formula not showing",
  other: "Something else",
};
const TABS = [
  { k: "open", label: "Open" },
  { k: "resolved", label: "Fixed" },
  { k: "dismissed", label: "Dismissed" },
  { k: "all", label: "All" },
] as const;

/** Questions students flagged during a test or from the result review. Fix the question in the bank, then mark the report fixed. */
export default function ReportsPage() {
  const toast = useToast();
  const [status, setStatus] = useState<(typeof TABS)[number]["k"]>("open");
  const { data, loading, error, reload, setData } = useAsync(() => adminReportsService.questionReports(status), [status]);
  const pager = usePagination(data?.items ?? [], 10);

  const update = async (r: QuestionReportItem, next: "open" | "resolved" | "dismissed") => {
    try {
      await adminReportsService.setReportStatus(r.id, next);
      if (data) setData({ ...data, items: data.items.filter((x) => status === "all" || x.id !== r.id).map((x) => (x.id === r.id ? { ...x, status: next } : x)) });
      toast.success(next === "resolved" ? "Marked as fixed" : next === "dismissed" ? "Report dismissed" : "Report reopened");
    } catch (e) {
      toast.error("Couldn't update the report", e instanceof Error ? e.message : undefined);
    }
  };

  return (
    <RequirePermission perm="reports">
      <PageHeader title="Reported questions" description="Questions students reported during a test or after it. Fix the question in the Question Bank, then mark the report as fixed — the student is told it was fixed." />
      <div className="mb-5 inline-flex rounded-xl border border-navy-100 bg-white p-1">
        {TABS.map((t) => (
          <button key={t.k} onClick={() => setStatus(t.k)} className={cn("rounded-lg px-3.5 py-1.5 text-sm font-semibold", status === t.k ? "bg-navy-900 text-white" : "text-navy-500 hover:text-navy-900")}>
            {t.label}
            {t.k !== "all" && data?.counts[t.k] ? <span className="ml-1.5 opacity-70">{data.counts[t.k]}</span> : null}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <CardSkeleton lines={6} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load reports."} onRetry={reload} />
      ) : !data.items.length ? (
        <EmptyState icon={<Flag className="h-5 w-5" />} title={status === "open" ? "No open reports" : "Nothing here"} description="Reports from students will appear here." />
      ) : (
        <div className="space-y-3">
          {pager.items.map((r) => (
            <article key={r.id} className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-center gap-2 text-xs text-navy-500">
                <Badge tone={r.reason === "wrong_answer" || r.reason === "wrong_options" ? "danger" : "warning"}>{REASON[r.reason] ?? "Something else"}</Badge>
                {r.scope && <span className="font-semibold text-navy-700">{r.scope}</span>}
                {r.subject && <span>· {r.subject}</span>}
                <span>
                  · by {r.studentName ?? "a student"} · {formatDate(r.createdAt, { day: "numeric", month: "short" })}
                </span>
                {r.status !== "open" && <Badge tone={r.status === "resolved" ? "success" : "neutral"} className="ml-auto">{r.status === "resolved" ? "Fixed" : "Dismissed"}</Badge>}
              </div>
              <RichText as="p" text={r.questionText ?? "(question deleted)"} className="mt-3 line-clamp-3 text-sm font-medium text-navy-900" />
              {r.message && <p className="mt-2 rounded-xl bg-surface px-3.5 py-2.5 text-sm text-navy-700">“{r.message}”</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href={`/super-admin/questions/${r.questionId}/edit`} className="inline-flex h-9 items-center rounded-xl border border-navy-200 px-3.5 text-sm font-semibold text-navy-800 hover:border-navy-400">
                  Open question
                </Link>
                {r.status === "open" ? (
                  <>
                    <Button size="sm" leftIcon={<Check className="h-4 w-4" />} onClick={() => void update(r, "resolved")}>
                      Mark fixed
                    </Button>
                    <Button size="sm" variant="ghost" leftIcon={<X className="h-4 w-4" />} onClick={() => void update(r, "dismissed")}>
                      Dismiss
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="ghost" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={() => void update(r, "open")}>
                    Reopen
                  </Button>
                )}
              </div>
            </article>
          ))}
          <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
            <PaginationBar
              page={pager.page}
              pageSize={pager.pageSize}
              total={pager.total}
              onPageChange={pager.setPage}
              onPageSizeChange={pager.setPageSize}
              pageSizeOptions={[10, 25, 50]}
              className="border-t-0"
            />
          </div>
        </div>
      )}
    </RequirePermission>
  );
}
