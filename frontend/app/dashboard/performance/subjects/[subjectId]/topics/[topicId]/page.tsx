"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, CheckCircle2, ExternalLink, Minus, PlayCircle, X, XCircle } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { insightsService, type TopicMistake } from "@/services/insights.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { OptionImage, QuestionImage, RichText } from "@/components/common/RichText";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";

type Filter = "all" | "wrong" | "unanswered";

/**
 * /dashboard/performance/subjects/[subjectId]/topics/[topicId] — one topic across every test the student
 * has taken: how many of its questions were right, wrong or left, and each wrong or unanswered question
 * with the student's answer, the correct answer and the explanation.
 */
export default function TopicMistakesPage() {
  const { subjectId, topicId } = useParams<{ subjectId: string; topicId: string }>();
  const { data, loading, error, reload } = useAsync(() => insightsService.topicMistakes(topicId), [topicId]);
  const progress = useAsync(() => insightsService.progress(), []);
  const [filter, setFilter] = useState<Filter>("all");

  const list = useMemo(() => (data?.questions ?? []).filter((q) => filter === "all" || q.status === filter), [data, filter]);
  const pager = usePagination(list, 10);
  const c = data?.counts;
  const share = (n: number) => (c && c.total ? (n / c.total) * 100 : 0);

  // "Practise this topic": a topic test on it, in the student's course.
  const course = progress.data?.course;
  const practise = course
    ? `/test/start?${new URLSearchParams({ category: course.category, [course.category === "class" ? "classId" : "examId"]: course.id, subjectId, topicId, mode: "topic" }).toString()}`
    : "/test/start";

  return (
    <>
      <PageHeader
        title={data ? data.topic.name : "Topic"}
        description={data ? `${data.subject.name} · the questions you got wrong or left, from all your tests` : "Your wrong and unanswered questions"}
        action={
          data && (
            <ButtonLink href={practise} variant="accent" leftIcon={<PlayCircle className="h-4 w-4" />}>
              Practise this topic
            </ButtonLink>
          )
        }
      />
      <Link href={`/dashboard/performance/subjects/${subjectId}`} className="-mt-2 mb-5 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" /> Back to {data?.subject.name ?? "subject"}
      </Link>

      {loading ? (
        <div className="space-y-6">
          <CardSkeleton lines={2} />
          <CardSkeleton lines={6} />
        </div>
      ) : error || !data || !c ? (
        <ErrorState message={error?.message ?? "Couldn’t load this topic."} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          {/* Every question of this topic in your tests: right, wrong, left */}
          <div className="no-hover overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
            <div className="grid grid-cols-2 divide-navy-100 sm:grid-cols-4 sm:divide-x">
              {[
                { label: "Questions", value: c.total, note: `${c.tests} ${c.tests === 1 ? "test" : "tests"}`, tone: "text-navy-900" },
                { label: "Correct", value: c.correct, note: `${Math.round(share(c.correct))}%`, tone: "text-success-600" },
                { label: "Wrong", value: c.wrong, note: `${Math.round(share(c.wrong))}%`, tone: "text-danger-600" },
                { label: "Unanswered", value: c.unanswered, note: `${Math.round(share(c.unanswered))}%`, tone: "text-warning-600" },
              ].map((s) => (
                <div key={s.label} className="px-5 py-4">
                  <p className="text-[13px] font-medium text-navy-500">{s.label}</p>
                  <p className="mt-1 flex items-baseline gap-2">
                    <span className={cn("font-display text-[28px] font-bold leading-none tabular-nums", s.tone)}>{s.value}</span>
                    <span className="text-xs text-navy-400">{s.note}</span>
                  </p>
                </div>
              ))}
            </div>
            <div className="flex h-2 bg-navy-100" aria-hidden>
              <span className="h-full bg-success-500" style={{ width: `${share(c.correct)}%` }} />
              <span className="h-full bg-danger-500" style={{ width: `${share(c.wrong)}%` }} />
              <span className="h-full bg-warning-400" style={{ width: `${share(c.unanswered)}%` }} />
            </div>
          </div>

          {/* Wrong / unanswered filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div role="tablist" className="inline-flex rounded-xl bg-navy-100/70 p-1">
              {(
                [
                  { k: "all", label: "All", n: c.wrong + c.unanswered },
                  { k: "wrong", label: "Wrong", n: c.wrong },
                  { k: "unanswered", label: "Unanswered", n: c.unanswered },
                ] as const
              ).map((t) => (
                <button
                  key={t.k}
                  role="tab"
                  aria-selected={filter === t.k}
                  onClick={() => {
                    setFilter(t.k);
                    pager.setPage(1);
                  }}
                  className={cn("rounded-lg px-3.5 py-1.5 text-sm font-semibold transition", filter === t.k ? "bg-accent-400 text-white" : "text-navy-600 hover:bg-white/70 hover:text-navy-900")}
                >
                  {t.label} <span className="tabular-nums opacity-70">{t.n}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-navy-500">Newest test first</p>
          </div>

          {list.length ? (
            <>
              <ul className="space-y-4">
                {pager.items.map((q, i) => (
                  <MistakeCard key={`${q.attemptId}-${q.id}-${i}`} q={q} />
                ))}
              </ul>
              <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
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
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-navy-200 bg-white p-10 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-success-500" />
              <p className="mt-3 font-semibold text-navy-900">{c.total ? "Nothing here: well done!" : "No questions from this topic yet"}</p>
              <p className="mt-1 text-sm text-navy-500">{c.total ? "You have no questions of this kind in this topic." : "Take a test with this topic to see your answers here."}</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** One wrong or unanswered question: which test, the question, the options (yours and the right one) and the explanation. */
function MistakeCard({ q }: { q: TopicMistake }) {
  const wrong = q.status === "wrong";
  return (
    <li className="relative overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
      <span className={cn("absolute inset-y-0 left-0 w-1.5", wrong ? "bg-danger-500" : "bg-warning-400")} aria-hidden />
      <div className="flex flex-wrap items-center gap-2 border-b border-navy-100 bg-surface/60 py-2.5 pl-6 pr-4">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold", wrong ? "bg-danger-50 text-danger-700" : "bg-warning-50 text-warning-800")}>
          {wrong ? <XCircle className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />} {wrong ? "Wrong answer" : "Not answered"}
        </span>
        <span className="min-w-0 truncate text-[12.5px] text-navy-600" title={q.testTitle}>
          {q.testTitle}
          {q.date && <span className="text-navy-400">{` · ${formatDate(q.date, { day: "numeric", month: "short" })}`}</span>}
        </span>
        <Link href={`/results/${q.attemptId}`} className="ml-auto inline-flex items-center gap-1 text-[12px] font-semibold text-royal-700 hover:underline">
          Open test <ExternalLink className="h-3 w-3" />
        </Link>
      </div>

      <div className="space-y-4 py-4 pl-6 pr-4 sm:pr-6">
        <div>
          <RichText as="p" text={q.text} className="text-[15px] font-semibold leading-relaxed text-navy-900" />
          <QuestionImage src={q.imageUrl} className="mt-3" />
        </div>

        <ul className="grid gap-2 md:grid-cols-2">
          {q.options.map((o) => {
            const isRight = o.key === q.correctOption;
            const isMine = o.key === q.selected;
            return (
              <li
                key={o.key}
                className={cn(
                  "flex items-start gap-3 rounded-xl border-2 px-3 py-2.5 text-[14px] leading-snug",
                  isRight ? "border-success-500 bg-success-50/70 text-navy-900" : isMine ? "border-danger-400 bg-danger-50/70 text-navy-900" : "border-navy-100 text-navy-600",
                )}
              >
                <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-bold", isRight ? "bg-success-600 text-white" : isMine ? "bg-danger-600 text-white" : "bg-navy-50 text-navy-500")}>
                  {isRight ? <Check className="h-4 w-4" strokeWidth={3} /> : isMine ? <X className="h-4 w-4" strokeWidth={3} /> : o.key}
                </span>
                <span className="min-w-0 flex-1 pt-0.5">
                  <RichText text={o.text} />
                  <OptionImage src={o.imageUrl} label={o.key} />
                  {isMine && <span className="ml-2 rounded-full bg-danger-600 px-2 py-0.5 text-[11px] font-semibold text-white">Your answer</span>}
                  {isRight && <span className="ml-2 rounded-full bg-success-600 px-2 py-0.5 text-[11px] font-semibold text-white">Correct answer</span>}
                </span>
              </li>
            );
          })}
        </ul>

        {q.explanation && (
          <div className="rounded-xl border border-royal-100 bg-royal-50/50 px-4 py-3">
            <p className="text-[12px] font-bold uppercase tracking-wide text-royal-700">{`Why ${q.correctOption} is correct`}</p>
            <RichText as="p" text={q.explanation} className="mt-1 text-[14px] leading-relaxed text-navy-700" />
          </div>
        )}
      </div>
    </li>
  );
}
