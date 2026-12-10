"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Check, CheckCircle2, ChevronDown, ExternalLink, Minus, PlayCircle, X, XCircle } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { insightsService, type TopicMistake } from "@/services/insights.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { OptionImage, QuestionImage } from "@/components/common/RichText";
import { QuestionContent } from "@/components/common/QuestionHtml";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";
import { shortOptions } from "@/utils/optionLayout";
import { formatKeys, hasKey } from "@/utils/answerKeys";

type Filter = "all" | "correct" | "wrong" | "unanswered";

/**
 * /dashboard/performance/subjects/[subjectId]/topics/[topicId] — one topic across every test the student
 * has taken: how many of its questions were right, wrong or left, and each question (filter: all, correct,
 * wrong, unanswered), grouped in one collapsible card per test, with the student's answer, the correct
 * answer and the explanation.
 */
export default function TopicMistakesPage() {
  const { subjectId, topicId } = useParams<{ subjectId: string; topicId: string }>();
  const { data, loading, error, reload } = useAsync(() => insightsService.topicMistakes(topicId), [topicId]);
  const progress = useAsync(() => insightsService.progress(), []);
  const [filter, setFilter] = useState<Filter>("all");

  const list = useMemo(() => (data?.questions ?? []).filter((q) => filter === "all" || q.status === filter), [data, filter]);
  // One card per test (sitting), newest first, with that test's questions of this topic inside.
  const groups = useMemo(() => {
    const byAttempt = new Map<string, TestGroup>();
    list.forEach((q) => {
      const g = byAttempt.get(q.attemptId) ?? { attemptId: q.attemptId, testTitle: q.testTitle, date: q.date, questions: [] };
      g.questions.push(q);
      byAttempt.set(q.attemptId, g);
    });
    return [...byAttempt.values()];
  }, [list]);
  const pager = usePagination(groups, 5);
  // Opened / closed by the student; untouched: only the first test on the page is open.
  const [open, setOpen] = useState<Record<string, boolean>>({});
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
        description={data ? `${data.subject.name} · every question of this topic from all your tests: correct, wrong and left` : "Your questions in this topic"}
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
              <span className="h-full bg-warning-600" style={{ width: `${share(c.unanswered)}%` }} />
            </div>
          </div>

          {/* All / correct / wrong / unanswered filter */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Phones: two rows of two (one row of four only when "Unanswered 12" fits whole); tablets up: compact. */}
            <div role="tablist" className="grid w-full grid-cols-2 gap-0.5 rounded-xl bg-navy-100/70 p-1 min-[540px]:grid-cols-4 sm:inline-flex sm:w-auto sm:gap-0">
              {(
                [
                  { k: "all", label: "All", n: c.correct + c.wrong + c.unanswered },
                  { k: "correct", label: "Correct", n: c.correct },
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
                  className={cn("min-w-0 whitespace-nowrap rounded-lg px-1.5 py-1.5 text-[13px] font-semibold transition sm:px-3.5 sm:text-sm", filter === t.k ? "bg-accent-400 text-white" : "text-navy-600 hover:bg-white/70 hover:text-navy-900")}
                >
                  {t.label} <span className="tabular-nums opacity-70">{t.n}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-navy-500">
              {groups.length} {groups.length === 1 ? "test" : "tests"} · newest first
            </p>
          </div>

          {list.length ? (
            <>
              <ul className="space-y-4">
                {pager.items.map((g, i) => (
                  <TestCard key={g.attemptId} g={g} open={open[g.attemptId] ?? i === 0} onToggle={(v) => setOpen((o) => ({ ...o, [g.attemptId]: v }))} />
                ))}
              </ul>
              <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
                <PaginationBar
                  page={pager.page}
                  pageSize={pager.pageSize}
                  total={pager.total}
                  onPageChange={pager.setPage}
                  onPageSizeChange={pager.setPageSize}
                  pageSizeOptions={[5, 10, 20]}
                  className="border-t-0"
                />
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-navy-200 bg-white p-10 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-success-500" />
              <p className="mt-3 font-semibold text-navy-900">{!c.total ? "No questions from this topic yet" : filter === "correct" ? "No correct answers here yet" : "Nothing here: well done!"}</p>
              <p className="mt-1 text-sm text-navy-500">{c.total ? "You have no questions of this kind in this topic." : "Take a test with this topic to see your answers here."}</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}

interface TestGroup {
  attemptId: string;
  testTitle: string;
  date: string | null;
  questions: TopicMistake[];
}

/** One test: its name, date and "View result" once at the top; a click opens or closes its questions. */
function TestCard({ g, open, onToggle }: { g: TestGroup; open: boolean; onToggle: (open: boolean) => void }) {
  const right = g.questions.filter((q) => q.status === "correct").length;
  const wrong = g.questions.filter((q) => q.status === "wrong").length;
  const left = g.questions.filter((q) => q.status === "unanswered").length;
  const bodyId = `test-${g.attemptId}`;
  return (
    <li className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
      <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 bg-surface/60 px-4 py-3 sm:px-5", open && "border-b border-navy-100")}>
        <button type="button" onClick={() => onToggle(!open)} aria-expanded={open} aria-controls={bodyId} className="group flex min-w-0 flex-1 basis-52 items-center gap-3 text-left">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-navy-200 bg-white text-navy-600 transition group-hover:border-navy-300 group-hover:text-navy-900">
            <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          </span>
          <span className="min-w-0">
            <span className="line-clamp-2 block break-words font-semibold leading-snug text-navy-900 sm:line-clamp-1" title={g.testTitle}>
              {g.testTitle}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-navy-500">
              {g.date && <span>{formatDate(g.date, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}</span>}
              {right > 0 && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-success-700">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {right} correct
                </span>
              )}
              {wrong > 0 && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-danger-700">
                  <XCircle className="h-3.5 w-3.5" /> {wrong} wrong
                </span>
              )}
              {left > 0 && (
                <span className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-warning-700">
                  <Minus className="h-3.5 w-3.5" /> {left} not answered
                </span>
              )}
            </span>
          </span>
        </button>
        {/* When the row is too narrow this wraps under the title (right-aligned) instead of squeezing it. */}
        <Link href={`/results/${g.attemptId}`} className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[13px] font-semibold text-royal-700 hover:bg-royal-50 hover:underline">
          View result <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>
      {open && (
        <ol id={bodyId} className="divide-y divide-navy-100">
          {g.questions.map((q, i) => (
            <MistakeItem key={`${q.id}-${i}`} q={q} />
          ))}
        </ol>
      )}
    </li>
  );
}

const STATUS_LOOK = {
  correct: { pill: "bg-success-50 text-success-700", label: "Correct answer", Icon: CheckCircle2 },
  wrong: { pill: "bg-danger-50 text-danger-700", label: "Wrong answer", Icon: XCircle },
  unanswered: { pill: "bg-warning-50 text-warning-800", label: "Not answered", Icon: Minus },
} as const;

/** One question of the test (right, wrong or left): the question, the options (yours and the right one) and the explanation. */
function MistakeItem({ q }: { q: TopicMistake }) {
  const look = STATUS_LOOK[q.status];
  const short = shortOptions(q.options);
  return (
    <li>
      <div className="space-y-4 px-4 py-4 sm:px-6">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold", look.pill)}>
          <look.Icon className="h-3.5 w-3.5" /> {look.label}
        </span>
        <div>
          <QuestionContent compact html={q.textHtml} text={q.text} className="text-[15px] font-semibold leading-relaxed text-navy-900" />
          <QuestionImage compact src={q.imageUrl} className="mt-3" />
        </div>

        <ul className={cn("grid gap-2 md:grid-cols-2", short && "min-[360px]:grid-cols-2")}>
          {q.options.map((o) => {
            const isRight = hasKey(q.correctOption, o.key);
            const isMine = hasKey(q.selected, o.key);
            return (
              <li
                key={o.key}
                className={cn(
                  "flex min-w-0 items-start gap-3 rounded-xl border-2 px-3 py-2.5 text-[14px] leading-snug", short && "max-md:gap-2",
                  isRight ? "border-success-500 bg-success-50/70 text-navy-900" : isMine ? "border-danger-400 bg-danger-50/70 text-navy-900" : "border-navy-100 text-navy-600",
                )}
              >
                <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-bold", isRight ? "bg-success-600 text-white" : isMine ? "bg-danger-600 text-white" : "bg-navy-50 text-navy-500")}>
                  {isRight ? <Check className="h-4 w-4" strokeWidth={3} /> : isMine ? <X className="h-4 w-4" strokeWidth={3} /> : o.key}
                </span>
                <span className="min-w-0 flex-1 pt-0.5">
                  <QuestionContent compact html={o.html} text={o.text} />
                  <OptionImage compact src={o.imageUrl} label={o.key} />
                  {isMine && isRight ? (
                    <span className="ml-2 inline-block rounded-full bg-success-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {short ? (
                        <>
                          <span className="md:hidden">Your answer</span>
                          <span className="hidden md:inline">Your answer · correct</span>
                        </>
                      ) : (
                        "Your answer · correct"
                      )}
                    </span>
                  ) : isMine ? (
                    <span className="ml-2 inline-block rounded-full bg-danger-600 px-2 py-0.5 text-[11px] font-semibold text-white">Your answer</span>
                  ) : isRight ? (
                    <span className="ml-2 inline-block rounded-full bg-success-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {short ? (
                        <>
                          <span className="md:hidden">Correct</span>
                          <span className="hidden md:inline">Correct answer</span>
                        </>
                      ) : (
                        "Correct answer"
                      )}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>

        {(q.explanation || q.explanationHtml) && (
          <div className="rounded-xl border border-royal-100 bg-royal-50/50 px-4 py-3">
            <p className="text-[12px] font-bold uppercase tracking-wide text-royal-700">{`Why ${formatKeys(q.correctOption)} ${q.correctOption.length > 1 ? "are" : "is"} correct`}</p>
            <QuestionContent html={q.explanationHtml} text={q.explanation} className="mt-1 text-[14px] leading-relaxed text-navy-700" />
          </div>
        )}
      </div>
    </li>
  );
}
