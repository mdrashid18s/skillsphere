"use client";

import { useState } from "react";
import { BookmarkCheck, CheckCircle2, EyeOff, Lightbulb, RotateCcw, XCircle } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { bookmarkService, type BookmarkItem } from "@/services/features.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ButtonLink } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { OptionImage, QuestionImage, RichText } from "@/components/common/RichText";
import { BookmarkButton } from "@/components/test/BookmarkButton";
import { QuestionLangToggle, useQuestionLang } from "@/components/test/QuestionLang";
import type { OptionKey } from "@/types/test";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";

const DIFF_TONE = { easy: "success", medium: "warning", hard: "danger" } as const;

/** A saved question: answer it again; the right answer and explanation show once its test was submitted. */
function SavedCard({ b, index }: { b: BookmarkItem; index: number }) {
  const [pick, setPick] = useState<OptionKey | null>(null);
  const lang = useQuestionLang();
  const done = pick !== null && b.revealed;
  const right = pick === b.correctOption;

  return (
    <article className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-navy-500">
        <span className="font-semibold text-navy-900">Q{index + 1}</span>
        {b.subject && <span>{b.subject}</span>}
        {b.topic && <span>· {b.topic}</span>}
        <span className="text-navy-400">· saved {formatDate(b.savedAt)}</span>
        <BookmarkButton questionId={b.questionId} className="ml-auto" />
        <Badge tone={DIFF_TONE[b.difficulty]} className="capitalize">
          {b.difficulty}
        </Badge>
      </div>
      <RichText as="p" text={lang.pick(b.text, b.textHi)} className="mt-3 text-[15px] font-medium leading-relaxed text-navy-900" />
      <QuestionImage src={b.imageUrl} />

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {b.options.map((o) => {
          const isCorrect = done && o.key === b.correctOption;
          const isWrongPick = done && o.key === pick && !right;
          return (
            <button
              key={o.key}
              type="button"
              disabled={done || !b.revealed}
              onClick={() => setPick(o.key)}
              className={cn(
                "flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-sm transition",
                isCorrect ? "border-success-500 bg-success-50 text-navy-900" : isWrongPick ? "border-danger-500 bg-danger-50 text-navy-900" : "border-navy-200 bg-white text-navy-700",
                !done && b.revealed && "hover:border-navy-400 hover:bg-surface",
              )}
            >
              <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-bold", isCorrect ? "bg-success-600 text-white" : isWrongPick ? "bg-danger-600 text-white" : "bg-navy-50 text-navy-700")}>{o.key}</span>
              <span className="min-w-0 flex-1 pt-0.5">
                <RichText text={lang.pick(o.text, o.textHi)} />
                <OptionImage src={o.imageUrl} label={o.key} />
              </span>
            </button>
          );
        })}
      </div>

      {!b.revealed ? (
        <p className="mt-4 flex items-center gap-2 rounded-xl bg-surface p-3 text-xs text-navy-500">
          <EyeOff className="h-4 w-4 shrink-0" /> The answer shows here after you submit the test this question is in.
        </p>
      ) : done ? (
        <div className={cn("mt-4 rounded-xl p-4 text-sm", right ? "bg-success-50" : "bg-surface")}>
          <p className={cn("flex items-center gap-2 font-semibold", right ? "text-success-700" : "text-danger-700")}>
            {right ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
            {right ? "Correct. Well done!" : `Not yet. The right answer is ${b.correctOption}.`}
          </p>
          {b.selected && <p className="mt-1 text-xs text-navy-500">In the test you chose {b.selected}.</p>}
          {b.explanation && (
            <div className="mt-3 flex gap-2 text-navy-700">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-royal-600" />
              <RichText as="div" text={lang.pick(b.explanation, b.explanationHi)} />
            </div>
          )}
          <button type="button" onClick={() => setPick(null)} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 hover:text-navy-900">
            <RotateCcw className="h-3.5 w-3.5" /> Try again
          </button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-navy-400">Pick an answer to check it.</p>
      )}
    </article>
  );
}

export default function BookmarksPage() {
  const [subjectId, setSubjectId] = useState<string | undefined>();
  const { data, loading, error, reload } = useAsync(() => bookmarkService.list(subjectId), [subjectId]);
  const total = data?.subjects.reduce((s, x) => s + x.total, 0) ?? 0;
  const items = data?.items ?? [];
  const pager = usePagination(items, 10);

  return (
    <>
      <PageHeader
        title="Saved questions"
        description="Questions you marked for review or saved, to practise again before your exam."
        action={<QuestionLangToggle available={items.some((b) => !!b.textHi)} />}
      />

      {loading && !data ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <CardSkeleton key={i} lines={4} />
          ))}
        </div>
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load your saved questions."} onRetry={reload} />
      ) : !total ? (
        <EmptyState
          icon={<BookmarkCheck className="h-5 w-5" />}
          title="No saved questions yet"
          description="Mark a question for review during a test, or tap Save in the detailed analysis. It appears here once the test is submitted."
          action={<ButtonLink href="/test/start">Take a test</ButtonLink>}
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setSubjectId(undefined)} className={cn("rounded-xl px-3.5 py-2 text-sm font-semibold ring-1 ring-inset", !subjectId ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-navy-200 hover:ring-navy-400")}>
              All subjects <span className="ml-1 opacity-70">{total}</span>
            </button>
            {data.subjects.map((s) => (
              <button
                key={s.id}
                onClick={() => setSubjectId(s.id)}
                className={cn("rounded-xl px-3.5 py-2 text-sm font-semibold ring-1 ring-inset", subjectId === s.id ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-navy-200 hover:ring-navy-400")}
              >
                {s.name} <span className="ml-1 opacity-70">{s.total}</span>
              </button>
            ))}
          </div>
          {pager.items.map((b, i) => (
            <SavedCard key={b.questionId} b={b} index={(pager.page - 1) * pager.pageSize + i} />
          ))}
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
        </div>
      )}
    </>
  );
}
