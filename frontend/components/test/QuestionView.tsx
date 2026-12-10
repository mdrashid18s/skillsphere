"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ListChecks } from "lucide-react";
import type { AnswerState, AttemptQuestion } from "@/types/test";
import { cn } from "@/utils/cn";
import { hasKey, toggleKey } from "@/utils/answerKeys";
import { shortOptions } from "@/utils/optionLayout";
import { OptionImage, QuestionImage } from "@/components/common/RichText";
import { QuestionContent } from "@/components/common/QuestionHtml";
import { QuestionLangToggle, useQuestionLang } from "./QuestionLang";
import { ReportQuestionButton } from "./ReportQuestionButton";

interface Props {
  question: AttemptQuestion;
  answer: AnswerState;
  /** The whole new answer: "B", or every ticked option of a multiple-correct question ("AC"); null clears it. */
  onSelect: (k: string | null) => void;
  /** Already reported by this student (from the server or this session). */
  reported?: boolean;
  onReported?: (questionId: string) => void;
  /** Admin preview: no Report button (nothing is sent anywhere). */
  preview?: boolean;
}

export function QuestionView({ question, answer, onSelect, reported, onReported, preview = false }: Props) {
  const { hindi } = useQuestionLang();
  const hasHindi = !!question.textHi;
  const withImages = question.options.some((o) => !!o.imageUrl || !!o.html?.includes("<img"));
  const multiple = !!question.multiple;
  // Short text answers ("a / an / some / many") also sit two per row, so the options fit on one screen.
  const short = !withImages && shortOptions(question.options);
  return (
    <AnimatePresence mode="wait">
      <motion.section key={question.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} aria-labelledby={`q-${question.id}`}>
        {/* The question number, then (right) the language switch when a Hindi version exists and the red Report button. */}
        <div className="flex items-center gap-2 text-sm">
          <span className="font-display font-semibold text-navy-900">Question {question.number}</span>
          <span className="ml-auto flex items-center gap-2">
            {hasHindi && <QuestionLangToggle available />}
            {!preview && <ReportQuestionButton questionId={question.id} reported={reported ?? question.reported} context="exam" onReported={onReported} />}
          </span>
        </div>

        <div id={`q-${question.id}`} className="mt-4 text-[17px] font-medium leading-relaxed text-navy-900 sm:text-lg">
          <QuestionContent compact html={question.textHtml} text={question.text} hindi={hindi ? question.textHi : null} />
        </div>
        <QuestionImage compact src={question.imageUrl} />

        {/* Multiple correct: say so plainly, the options become tick boxes. */}
        {multiple && (
          <p className="mt-4 flex items-start gap-2 rounded-xl border border-primary-100 bg-primary-50/60 px-3 py-2 text-sm text-primary-900">
            <ListChecks className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              <b>More than one option is correct.</b> Tick every correct option.
            </span>
          </p>
        )}

        {/* Options with pictures: a 2-column grid of equal tiles (letter + caption on top, picture below).
            Text-only options: the usual full-width rows. */}
        <div role={multiple ? "group" : "radiogroup"} data-no-track aria-labelledby={`q-${question.id}`} className={cn(multiple ? "mt-4" : "mt-6", "grid gap-3", (withImages || short) && "grid-cols-2")}>
          {question.options.map((o) => {
            const checked = multiple ? hasKey(answer.selected, o.key) : answer.selected === o.key;
            const hasContent = !!o.html || !!(hindi && o.textHi) || !!o.text;
            return (
              <button
                key={o.key}
                role={multiple ? "checkbox" : "radio"}
                aria-checked={checked}
                onClick={() => onSelect(multiple ? toggleKey(answer.selected, o.key) : checked ? null : o.key)}
                className={cn(
                  "group w-full rounded-2xl border text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200",
                  withImages ? "flex h-full flex-col p-2.5 sm:p-4" : short ? "flex min-w-0 items-center gap-3 p-3 sm:gap-4 sm:p-4" : "flex items-center gap-4 p-4",
                  checked ? "border-primary-500 bg-primary-50 shadow-[0_0_0_3px_rgba(24,32,47,0.10)]" : "border-navy-200 bg-white hover:border-primary-300 hover:bg-primary-50/30",
                )}
              >
                <span className={cn("flex min-w-0 items-center", withImages ? "w-full gap-2 sm:gap-3" : "gap-3")}>
                  {multiple && (
                    <span aria-hidden className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition", checked ? "border-primary-700 bg-primary-700 text-white" : "border-navy-300 bg-white group-hover:border-primary-400")}>
                      {checked && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                    </span>
                  )}
                  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-sm font-bold transition", checked ? "bg-primary-700 text-white" : "bg-navy-50 text-navy-600 group-hover:bg-primary-100 group-hover:text-primary-800")}>{o.key}</span>
                  {hasContent && (
                    <QuestionContent as="span" compact html={o.html} text={o.text} hindi={hindi ? o.textHi : null} className={cn("min-w-0 flex-1 text-[15px]", checked ? "font-semibold text-primary-950" : "text-navy-800")} />
                  )}
                </span>
                {withImages && <OptionImage compact src={o.imageUrl} label={o.key} className="mt-2 sm:mt-3" />}
              </button>
            );
          })}
        </div>
        {answer.selected && (
          <button onClick={() => onSelect(null)} className="mt-3 text-sm font-medium text-navy-500 underline-offset-2 hover:text-navy-800 hover:underline">
            Clear response
          </button>
        )}
      </motion.section>
    </AnimatePresence>
  );
}
