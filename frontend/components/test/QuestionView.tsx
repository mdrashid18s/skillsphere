"use client";

import { AnimatePresence, motion } from "framer-motion";
import type { AnswerState, AttemptQuestion, OptionKey } from "@/types/test";
import { cn } from "@/utils/cn";
import { OptionImage, QuestionImage, RichText } from "@/components/common/RichText";
import { QuestionLangToggle, useQuestionLang } from "./QuestionLang";

interface Props {
  question: AttemptQuestion;
  answer: AnswerState;
  onSelect: (k: OptionKey | null) => void;
}

export function QuestionView({ question, answer, onSelect }: Props) {
  const { pick } = useQuestionLang();
  const hasHindi = !!question.textHi;
  const withImages = question.options.some((o) => !!o.imageUrl);
  return (
    <AnimatePresence mode="wait">
      <motion.section key={question.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} aria-labelledby={`q-${question.id}`}>
        {/* Only the question number above the question (the language switch shows when a Hindi version exists). */}
        <div className="flex items-center gap-2 text-sm">
          <span className="font-display font-semibold text-navy-900">Question {question.number}</span>
          {hasHindi && (
            <span className="ml-auto">
              <QuestionLangToggle available />
            </span>
          )}
        </div>

        <p id={`q-${question.id}`} className="mt-4 text-[17px] font-medium leading-relaxed text-navy-900 sm:text-lg">
          <RichText text={pick(question.text, question.textHi)} />
        </p>
        <QuestionImage src={question.imageUrl} />

        {/* Options with pictures: a 2-column grid of equal tiles (letter + caption on top, picture below).
            Text-only options: the usual full-width rows. */}
        <div role="radiogroup" data-no-track aria-labelledby={`q-${question.id}`} className={cn("mt-6 grid gap-3", withImages && "grid-cols-2")}>
          {question.options.map((o) => {
            const checked = answer.selected === o.key;
            const text = pick(o.text, o.textHi);
            return (
              <button
                key={o.key}
                role="radio"
                aria-checked={checked}
                onClick={() => onSelect(checked ? null : o.key)}
                className={cn(
                  "group w-full rounded-2xl border text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200",
                  withImages ? "flex h-full flex-col p-2.5 sm:p-4" : "flex items-center gap-4 p-4",
                  checked ? "border-primary-500 bg-primary-50 shadow-[0_0_0_3px_rgba(24,32,47,0.10)]" : "border-navy-200 bg-white hover:border-primary-300 hover:bg-primary-50/30",
                )}
              >
                <span className={cn("flex min-w-0 items-center", withImages ? "w-full gap-2 sm:gap-3" : "gap-3")}>
                  <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-sm font-bold transition", checked ? "bg-primary-700 text-white" : "bg-navy-50 text-navy-600 group-hover:bg-primary-100 group-hover:text-primary-800")}>{o.key}</span>
                  {text && <RichText text={text} className={cn("min-w-0 text-[15px]", checked ? "font-semibold text-primary-950" : "text-navy-800")} />}
                </span>
                {withImages && <OptionImage src={o.imageUrl} label={o.key} className="mt-2 sm:mt-3" />}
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
