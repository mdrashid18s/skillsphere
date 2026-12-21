"use client";

import { useSite } from "@/contexts/SiteContext";
import { useMemo, useRef, useState } from "react";
import { useToast } from "@/contexts/ToastContext";
import { downloadPagePdf, pdfFileName } from "@/utils/pagePdf";
import Link from "next/link";
import { ArrowLeft, Download, FileSearch } from "lucide-react";
import { Button } from "@/components/common/Button";
import { useAsync } from "@/hooks/useAsync";
import { resultService } from "@/services/result.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { ReviewQuestion } from "@/components/results/ReviewQuestion";
import { SelectMenu } from "@/components/common/SelectMenu";
import { cn } from "@/utils/cn";
import { answerStatus } from "@/utils/answerKeys";
import type { ReviewedQuestion } from "@/types/result";
import { QuestionLangToggle } from "@/components/test/QuestionLang";
import { useRouteParams } from "@/hooks/useRouteParams";

type Filter = "all" | "correct" | "wrong" | "skipped";

/** Partly right (multiple correct) is listed with the wrong ones, as in the result's count. */
const statusOf = (q: ReviewedQuestion): Exclude<Filter, "all"> => {
  const s = answerStatus(q);
  return s === "partial" ? "wrong" : s;
};

export default function AnalysisPage() {
  const { href } = useSite();
  const { attemptId } = useRouteParams<{ attemptId: string }>();
  const { data, loading, error, reload } = useAsync(() => resultService.review(attemptId), [attemptId]);
  const [filter, setFilter] = useState<Filter>("all");
  const [topic, setTopic] = useState("all");

  const counts = useMemo(() => {
    const c = { all: 0, correct: 0, wrong: 0, skipped: 0 };
    (data ?? []).forEach((q) => {
      c.all++;
      c[statusOf(q)]++;
    });
    return c;
  }, [data]);

  const topics = useMemo(() => Array.from(new Set((data ?? []).map((q) => q.topic))), [data]);

  const list = useMemo(
    () =>
      (data ?? []).filter((q) => {
        const st = statusOf(q);
        return (filter === "all" || filter === st) && (topic === "all" || q.topic === topic);
      }),
    [data, filter, topic],
  );
  const pager = usePagination(list, 10);

  // "Download PDF": every question of the current filter (not just this page), as a real PDF file.
  const toast = useToast();
  const pdfRef = useRef<HTMLDivElement>(null);
  const [pdfing, setPdfing] = useState(false);
  const downloadPdf = async () => {
    setPdfing(true);
    try {
      // Let the full list render off-screen first.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (pdfRef.current) await downloadPagePdf(pdfRef.current, pdfFileName("Detailed analysis", filter !== "all" ? filter : null, topic !== "all" ? topic : null));
    } catch (e) {
      toast.error("Couldn’t make the PDF", e instanceof Error ? e.message : undefined);
    } finally {
      setPdfing(false);
    }
  };

  const tabs: { k: Filter; label: string }[] = [
    { k: "all", label: "All" },
    { k: "wrong", label: "Incorrect" },
    { k: "skipped", label: "Unattempted" },
    { k: "correct", label: "Correct" },
  ];

  return (
    <>
      <Link href={href(`/results/${attemptId}`)} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-navy-500 hover:text-navy-900 print:hidden">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <PageHeader
        title="Detailed analysis"
        description="Answers and explanations"
        action={
          <Button variant="outline" size="sm" className="print:hidden" leftIcon={<Download className="h-4 w-4" />} loading={pdfing} disabled={!list.length} onClick={() => void downloadPdf()}>
            {pdfing ? "Preparing PDF…" : "Download PDF"}
          </Button>
        }
      />
      <div className="sticky top-16 z-20 print:hidden -mx-2.5 mb-6 border-b border-navy-100 bg-surface/90 px-2.5 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:bg-white/90">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="tablist" className="flex flex-wrap gap-1">
            {tabs.map((t) => (
              <button key={t.k} role="tab" aria-selected={filter === t.k} onClick={() => { setFilter(t.k); pager.setPage(1); }} className={cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition", filter === t.k ? "bg-primary-700 text-white" : "text-navy-600 hover:bg-navy-100")}>
                {t.label} <span className="ml-1 tabular-nums opacity-70">{counts[t.k]}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
          <QuestionLangToggle available={(data ?? []).some((q) => !!q.textHi)} />
          <div className="flex items-center gap-2 text-sm text-navy-600">
            <span className="whitespace-nowrap">Topic</span>
            <SelectMenu
              size="sm"
              align="right"
              value={topic}
              onChange={(v) => {
                setTopic(v);
                pager.setPage(1);
              }}
              ariaLabel="Filter by topic"
              className="w-40"
              buttonClassName="h-9 rounded-lg font-normal"
              options={[
                { value: "all", label: "All" },
                ...topics.map((s) => ({ value: s, label: s })),
              ]}
            />
          </div>
          </div>
        </div>
      </div>
      {loading ? (
        <div className="space-y-4">
          <CardSkeleton lines={4} />
          <CardSkeleton lines={4} />
        </div>
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : list.length === 0 ? (
        <EmptyState icon={<FileSearch className="h-5 w-5" />} title="Nothing in this filter" description="Try another filter" />
      ) : (
        <div className="space-y-4">
          {pager.items.map((q) => (
            <ReviewQuestion key={q.id} q={q} />
          ))}
          <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card print:hidden">
            <PaginationBar
              page={pager.page}
              pageSize={pager.pageSize}
              total={pager.total}
              onPageChange={pager.setPage}
              onPageSizeChange={pager.setPageSize}
              pageSizeOptions={[10, 20, 50]}
              className="border-t-0"
            />
          </div>
        </div>
      )}

      {/* Off-screen copy of the whole list, only while the PDF is being made. */}
      {pdfing && (
        <div ref={pdfRef} aria-hidden className="fixed left-[-10000px] top-0 w-[820px] space-y-4 bg-white p-2">
          <div className="pb-2">
            <p className="font-display text-xl font-bold text-navy-900">Detailed analysis</p>
            <p className="text-sm text-navy-500">{`${list.length} ${list.length === 1 ? "question" : "questions"} · ${counts.correct} correct · ${counts.wrong} incorrect · ${counts.skipped} unattempted`}</p>
          </div>
          {list.map((q) => (
            <ReviewQuestion key={q.id} q={q} />
          ))}
        </div>
      )}
    </>
  );
}
