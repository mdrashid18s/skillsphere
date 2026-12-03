"use client";

import { useSite } from "@/contexts/SiteContext";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, FileSearch } from "lucide-react";
import { Button } from "@/components/common/Button";
import { useAsync } from "@/hooks/useAsync";
import { resultService } from "@/services/result.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { ReviewQuestion } from "@/components/results/ReviewQuestion";
import { cn } from "@/utils/cn";
import { QuestionLangToggle } from "@/components/test/QuestionLang";

type Filter = "all" | "correct" | "wrong" | "skipped";

export default function AnalysisPage() {
  const { href } = useSite();
  const { attemptId } = useParams<{ attemptId: string }>();
  const { data, loading, error, reload } = useAsync(() => resultService.review(attemptId), [attemptId]);
  const [filter, setFilter] = useState<Filter>("all");
  const [topic, setTopic] = useState("all");

  const counts = useMemo(() => {
    const c = { all: 0, correct: 0, wrong: 0, skipped: 0 };
    (data ?? []).forEach((q) => {
      c.all++;
      if (!q.selected) c.skipped++;
      else if (q.selected === q.correctOption) c.correct++;
      else c.wrong++;
    });
    return c;
  }, [data]);

  const topics = useMemo(() => Array.from(new Set((data ?? []).map((q) => q.topic))), [data]);

  const list = useMemo(
    () =>
      (data ?? []).filter((q) => {
        const st = !q.selected ? "skipped" : q.selected === q.correctOption ? "correct" : "wrong";
        return (filter === "all" || filter === st) && (topic === "all" || q.topic === topic);
      }),
    [data, filter, topic],
  );
  const pager = usePagination(list, 10);

  const tabs: { k: Filter; label: string }[] = [
    { k: "all", label: "All" },
    { k: "wrong", label: "Incorrect" },
    { k: "skipped", label: "Unattempted" },
    { k: "correct", label: "Correct" },
  ];

  return (
    <>
      <Link href={href(`/results/${attemptId}`)} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-navy-500 hover:text-navy-900 print:hidden">
        <ArrowLeft className="h-4 w-4" /> Back to result
      </Link>
      <PageHeader
        title="Detailed analysis"
        description="Every question with the correct answer and a worked explanation."
        action={
          <Button variant="outline" size="sm" className="print:hidden" leftIcon={<Download className="h-4 w-4" />} onClick={() => window.print()}>
            Download PDF
          </Button>
        }
      />
      <div className="sticky top-16 z-20 print:hidden -mx-4 mb-6 border-b border-navy-100 bg-surface/90 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:bg-white/90">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="tablist" className="flex gap-1 overflow-x-auto">
            {tabs.map((t) => (
              <button key={t.k} role="tab" aria-selected={filter === t.k} onClick={() => { setFilter(t.k); pager.setPage(1); }} className={cn("whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition", filter === t.k ? "bg-primary-700 text-white" : "text-navy-600 hover:bg-navy-100")}>
                {t.label} <span className="ml-1 tabular-nums opacity-70">{counts[t.k]}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
          <QuestionLangToggle available={(data ?? []).some((q) => !!q.textHi)} />
          <label className="flex items-center gap-2 text-sm text-navy-600">
            <span className="whitespace-nowrap">Topic</span>
            <select value={topic} onChange={(e) => { setTopic(e.target.value); pager.setPage(1); }} className="h-9 rounded-lg border border-navy-200 bg-white px-2 text-sm focus:outline-none focus:ring-4 focus:ring-primary-100">
              <option value="all">All</option>
              {topics.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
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
        <EmptyState icon={<FileSearch className="h-5 w-5" />} title="Nothing in this filter" description="Try another filter to see more questions." />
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
    </>
  );
}
