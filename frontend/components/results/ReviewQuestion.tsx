"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown, CircleDot, Clock, Lightbulb, ListChecks, XCircle } from "lucide-react";
import { answerStatus, hasKey } from "@/utils/answerKeys";
import type { ReviewedQuestion } from "@/types/result";
import { DifficultyBadge, Badge } from "@/components/common/Badge";
import { OptionImage, QuestionImage } from "@/components/common/RichText";
import { QuestionContent } from "@/components/common/QuestionHtml";
import { useQuestionLang } from "@/components/test/QuestionLang";
import { ReportQuestionButton } from "@/components/test/ReportQuestionButton";
import { formatSpan } from "@/utils/format";
import { cn } from "@/utils/cn";
import { shortOptions } from "@/utils/optionLayout";

/**
 * `preview`: shown in the admin question editor (no Report button).
 * `admin`: an admin reading a student's answers (no Report button; "Student's answer" wording).
 */
export function ReviewQuestion({ q, preview = false, admin = false }: { q: ReviewedQuestion; preview?: boolean; admin?: boolean }) {
  const { hindi } = useQuestionLang();
  const you = admin ? "student" : "you";
  const multiple = !!q.multiple || q.correctOption.length > 1;
  const status = answerStatus(q);
  // Marks earned for this answer (from the server); older results only had right / wrong.
  const earned = q.score ?? (status === "correct" ? q.marks : null);
  const short = shortOptions(q.options);
  const [showWhy, setShowWhy] = useState(preview);
  return (
    <article className="break-inside-avoid rounded-2xl border border-navy-100 bg-white p-4 shadow-card sm:p-5 print:shadow-none" aria-labelledby={`rq-${q.id}`}>
      {/* Left: Q no., badges, topic (they wrap). Right: the time spent on this question, pinned to the card's top-right corner. */}
      <div className="flex items-start gap-2 text-sm">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <span className="font-display font-semibold text-navy-900">Q{q.number}</span>
          {status === "correct" && <Badge tone="success" icon={<CheckCircle2 className="h-3 w-3" />}>Correct · +{earned ?? q.marks}</Badge>}
          {status === "partial" && <Badge tone="warning" icon={<CircleDot className="h-3 w-3" />}>Partly correct · +{earned}</Badge>}
          {status === "wrong" && <Badge tone="danger" icon={<XCircle className="h-3 w-3" />}>{earned === null ? "Incorrect" : earned < 0 ? `Incorrect · −${Math.abs(earned)}` : "Incorrect · 0"}</Badge>}
          {status === "skipped" && <Badge>Not attempted</Badge>}
          {multiple && <Badge tone="info" icon={<ListChecks className="h-3 w-3" />}>Multiple correct</Badge>}
          <DifficultyBadge difficulty={q.difficulty} />
          <span className="text-navy-400">{q.topic}</span>
        </div>
        <span className="inline-flex shrink-0 items-center gap-2 pt-0.5">
          {/* On every question, 0 too (opened only briefly, or never). */}
          <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-navy-500" title="Time spent on this question">
            <Clock className="h-3.5 w-3.5 text-info-600" aria-hidden /> {formatSpan(q.timeSpent ?? 0)}
          </span>
          {!preview && !admin && <ReportQuestionButton questionId={q.id} reported={q.reported} context="review" />}
        </span>
      </div>
      <div id={`rq-${q.id}`} className="mt-3 font-medium leading-relaxed text-navy-900">
        <QuestionContent compact html={q.textHtml} text={q.text} hindi={hindi ? q.textHi : null} />
      </div>
      <QuestionImage compact src={q.imageUrl} />
      {/* Extra row gap so an option's label, sitting on its top border, never touches the option above. */}
      <ul className={cn("mt-5 grid gap-x-2 gap-y-4 sm:grid-cols-2", short && "min-[360px]:grid-cols-2")}>
        {q.options.map((o) => {
          const isCorrect = hasKey(q.correctOption, o.key);
          const isChosen = hasKey(q.selected, o.key);
          // "Correct answer" / "Your answer" as an oval on the right of the option's top border (half above, half below).
          const label = isCorrect
            ? multiple && q.selected ? (isChosen ? `Correct · ${you} ticked it` : `Correct · ${you} missed it`) : "Correct answer"
            : isChosen ? (admin ? "Student’s answer" : "Your answer") : null;
          return (
            <li
              key={o.key}
              className={cn(
                "relative min-w-0 rounded-xl border text-sm", short ? "px-3 sm:px-3.5" : "px-3.5", label ? "pb-2.5 pt-3.5" : "py-2.5",
                isCorrect ? "border-success-500/40 bg-success-50 text-success-700" : isChosen ? "border-danger-500/40 bg-danger-50 text-danger-700" : "border-navy-100 text-navy-700",
              )}
            >
              {label && (
                <span className={cn("absolute right-3 top-0 max-w-[calc(100%-1.5rem)] -translate-y-1/2 truncate whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-4 text-white shadow-sm", isCorrect ? "bg-success-600" : "bg-danger-600")}>
                  {label}
                </span>
              )}
              <span className="flex items-center gap-x-3">
                <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-bold", isCorrect ? "bg-success-600 text-white" : isChosen ? "bg-danger-600 text-white" : "bg-navy-50 text-navy-500")}>{o.key}</span>
                <QuestionContent compact html={o.html} text={o.text} hindi={hindi ? o.textHi : null} className="min-w-0 flex-1" />
              </span>
              <OptionImage compact src={o.imageUrl} label={o.key} />
            </li>
          );
        })}
      </ul>
      {/* Explanation: closed by default (tap to open / close); open in the editor preview, and always printed. */}
      {/* A slim row: the arrow sits right after the word. */}
      <div className="mt-3 rounded-xl bg-primary-50/60 text-sm text-navy-700">
        <button
          type="button"
          onClick={() => setShowWhy((v) => !v)}
          aria-expanded={showWhy}
          aria-controls={`why-${q.id}`}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left transition hover:bg-primary-50"
        >
          <Lightbulb className="h-3.5 w-3.5 shrink-0 text-primary-700" />
          <span className="text-[13px] font-semibold text-navy-900">Explanation</span>
          <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-navy-500 transition-transform print:hidden", showWhy && "rotate-180")} aria-hidden />
        </button>
        <div id={`why-${q.id}`} className={cn("pb-3 pl-[2.125rem] pr-3", !showWhy && "hidden print:block")}>
          {q.explanationHtml || q.explanation || q.explanationHi ? (
            <QuestionContent html={q.explanationHtml} text={q.explanation} hindi={hindi ? q.explanationHi : null} />
          ) : (
            <p className="text-navy-500">No explanation was added for this question.</p>
          )}
        </div>
      </div>
    </article>
  );
}
