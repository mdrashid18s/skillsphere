"use client";

import { CheckCircle2, CircleDot, Clock, Lightbulb, ListChecks, XCircle } from "lucide-react";
import { answerStatus, hasKey } from "@/utils/answerKeys";
import type { ReviewedQuestion } from "@/types/result";
import { DifficultyBadge, Badge } from "@/components/common/Badge";
import { OptionImage, QuestionImage } from "@/components/common/RichText";
import { QuestionContent } from "@/components/common/QuestionHtml";
import { useQuestionLang } from "@/components/test/QuestionLang";
import { ReportQuestionButton } from "@/components/test/ReportQuestionButton";
import { formatDuration } from "@/utils/format";
import { cn } from "@/utils/cn";
import { shortOptions } from "@/utils/optionLayout";

/** `preview`: shown in the admin question editor (no Report button). */
export function ReviewQuestion({ q, preview = false }: { q: ReviewedQuestion; preview?: boolean }) {
  const { hindi } = useQuestionLang();
  const multiple = !!q.multiple || q.correctOption.length > 1;
  const status = answerStatus(q);
  // Marks earned for this answer (from the server); older results only had right / wrong.
  const earned = q.score ?? (status === "correct" ? q.marks : null);
  const short = shortOptions(q.options);
  return (
    <article className="break-inside-avoid rounded-2xl border border-navy-100 bg-white p-5 shadow-card sm:p-6 print:shadow-none" aria-labelledby={`rq-${q.id}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-display font-semibold text-navy-900">Q{q.number}</span>
        {status === "correct" && <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Correct · +{earned ?? q.marks}</Badge>}
        {status === "partial" && <Badge tone="warning" icon={<CircleDot className="h-3 w-3" />}>Partly correct · +{earned}</Badge>}
        {status === "wrong" && <Badge tone="danger" icon={<XCircle className="h-3 w-3" />}>{earned === null ? "Incorrect" : earned < 0 ? `Incorrect · −${Math.abs(earned)}` : "Incorrect · 0"}</Badge>}
        {status === "skipped" && <Badge>Not attempted</Badge>}
        {multiple && <Badge tone="info" icon={<ListChecks className="h-3 w-3" />}>Multiple correct</Badge>}
        <DifficultyBadge difficulty={q.difficulty} />
        <span className="text-navy-400">{q.topic}</span>
        <span className="ml-auto inline-flex items-center gap-2">
          {q.timeSpent > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-navy-400">
              <Clock className="h-3 w-3" /> {formatDuration(q.timeSpent)}
            </span>
          )}
          {!preview && <ReportQuestionButton questionId={q.id} reported={q.reported} context="review" />}
        </span>
      </div>
      <div id={`rq-${q.id}`} className="mt-3 font-medium leading-relaxed text-navy-900">
        <QuestionContent compact html={q.textHtml} text={q.text} hindi={hindi ? q.textHi : null} />
      </div>
      <QuestionImage compact src={q.imageUrl} />
      <ul className={cn("mt-4 grid gap-2 sm:grid-cols-2", short && "min-[360px]:grid-cols-2")}>
        {q.options.map((o) => {
          const isCorrect = hasKey(q.correctOption, o.key);
          const isChosen = hasKey(q.selected, o.key);
          return (
            <li
              key={o.key}
              className={cn(
                "min-w-0 rounded-xl border py-2.5 text-sm", short ? "px-3 sm:px-3.5" : "px-3.5",
                isCorrect ? "border-success-500/40 bg-success-50 text-success-700" : isChosen ? "border-danger-500/40 bg-danger-50 text-danger-700" : "border-navy-100 text-navy-700",
              )}
            >
              <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-bold", isCorrect ? "bg-success-600 text-white" : isChosen ? "bg-danger-600 text-white" : "bg-navy-50 text-navy-500")}>{o.key}</span>
                <QuestionContent compact html={o.html} text={o.text} hindi={hindi ? o.textHi : null} className="min-w-0 flex-1" />
                {isCorrect && <span className={cn("text-xs font-semibold", short ? "basis-full pl-9 sm:ml-auto sm:basis-auto sm:pl-0" : "ml-auto")}>{multiple && q.selected ? (isChosen ? "Correct · you ticked it" : "Correct · you missed it") : "Correct answer"}</span>}
                {isChosen && !isCorrect && <span className={cn("text-xs font-semibold", short ? "basis-full pl-9 sm:ml-auto sm:basis-auto sm:pl-0" : "ml-auto")}>Your answer</span>}
              </span>
              <OptionImage compact src={o.imageUrl} label={o.key} />
            </li>
          );
        })}
      </ul>
      <div className="mt-4 flex gap-3 rounded-xl bg-primary-50/60 p-4 text-sm text-navy-700">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" />
        <div className="min-w-0 flex-1">
          <span className="font-semibold text-navy-900">Explanation</span>
          {q.explanationHtml || q.explanation || q.explanationHi ? (
            <QuestionContent html={q.explanationHtml} text={q.explanation} hindi={hindi ? q.explanationHi : null} className="mt-1" />
          ) : (
            <p className="mt-1 text-navy-500">No explanation was added for this question.</p>
          )}
        </div>
      </div>
    </article>
  );
}
