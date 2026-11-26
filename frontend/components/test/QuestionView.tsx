"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bookmark } from "lucide-react";
import type { AnswerState, AttemptQuestion, OptionKey } from "@/types/test";
import { cn } from "@/utils/cn";
import { QuestionImage, RichText } from "@/components/common/RichText";
import { BookmarkButton } from "./BookmarkButton";
import { QuestionLangToggle, useQuestionLang } from "./QuestionLang";

interface Props {
  question: AttemptQuestion;
  answer: AnswerState;
  total: number;
  onSelect: (k: OptionKey | null) => void;
}

export function QuestionView({ question, answer, total, onSelect }: Props) {
  const { pick } = useQuestionLang();
  const hasHindi = !!question.textHi;
  return (
    <AnimatePresence mode="wait">
      <motion.section key={question.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} aria-labelledby={`q-${question.id}`}>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-display font-semibold text-navy-900">
            Question {question.number}
            <span className="font-normal text-navy-400"> / {total}</span>
          </span>
          <span className="text-navy-300">·</span>
          <span className="text-navy-500">{question.subtopic}</span>
          <span className="ml-auto inline-flex items-center gap-2 text-xs text-navy-500">
            {answer.markedForReview && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 font-semibold text-violet-700">
                <Bookmark className="h-3 w-3" /> Marked
              </span>
            )}
            <span className="rounded-full bg-navy-50 px-2 py-0.5 font-medium">+{question.marks} / −1</span>
            <QuestionLangToggle available={hasHindi} />
            <BookmarkButton questionId={question.id} compact />
          </span>
        </div>

        <p id={`q-${question.id}`} className="mt-4 text-[17px] font-medium leading-relaxed text-navy-900 sm:text-lg">
          <RichText text={pick(question.text, question.textHi)} />
        </p>
        <QuestionImage src={question.imageUrl} />

        <div role="radiogroup" data-no-track aria-labelledby={`q-${question.id}`} className="mt-6 grid gap-3">
          {question.options.map((o) => {
            const checked = answer.selected === o.key;
            return (
              <button
                key={o.key}
                role="radio"
                aria-checked={checked}
                onClick={() => onSelect(checked ? null : o.key)}
                className={cn(
                  "group flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200",
                  checked ? "border-primary-500 bg-primary-50 shadow-[0_0_0_3px_rgba(24,32,47,0.10)]" : "border-navy-200 bg-white hover:border-primary-300 hover:bg-primary-50/30",
                )}
              >
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-sm font-bold transition", checked ? "bg-primary-700 text-white" : "bg-navy-50 text-navy-600 group-hover:bg-primary-100 group-hover:text-primary-800")}>{o.key}</span>
                <RichText text={pick(o.text, o.textHi)} className={cn("min-w-0 text-[15px]", checked ? "font-semibold text-primary-950" : "text-navy-800")} />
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
