"use client";

import type { AnswerState } from "@/types/test";
import { statusOf } from "@/hooks/useExamSession";
import { cn } from "@/utils/cn";

const STYLE = {
  not_visited: "bg-white text-navy-500 ring-1 ring-inset ring-navy-200 hover:ring-navy-300",
  unanswered: "bg-danger-50 text-danger-700 ring-1 ring-inset ring-danger-500/30",
  answered: "bg-success-500 text-white",
  // Theme gold with navy text (+ green dot when also answered).
  marked: "bg-accent-400 text-navy-900",
  answered_marked: "bg-accent-400 text-navy-900",
} as const;

const LABEL = {
  not_visited: "not visited",
  unanswered: "not answered",
  answered: "answered",
  marked: "marked for review",
  answered_marked: "answered and marked for review",
} as const;

export function PaletteLegend({ counts }: { counts: { answered: number; unanswered: number; marked: number; notVisited: number } }) {
  const items = [
    { cls: STYLE.answered, label: "Answered", n: counts.answered },
    { cls: STYLE.unanswered, label: "Not answered", n: counts.unanswered - counts.notVisited },
    { cls: STYLE.marked, label: "Marked", n: counts.marked },
    { cls: STYLE.not_visited, label: "Not visited", n: counts.notVisited },
  ];
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2 text-navy-600">
          <span className={cn("grid h-5 min-w-5 place-items-center rounded-md px-1 text-[10px] font-bold tabular-nums", i.cls)}>{i.n}</span>
          {i.label}
        </li>
      ))}
    </ul>
  );
}

export function QuestionPalette({ answers, current, onJump }: { answers: AnswerState[]; current: number; onJump: (i: number) => void }) {
  return (
    <div className="grid grid-cols-5 gap-2 sm:grid-cols-8 lg:grid-cols-5" role="list" aria-label="Question navigation">
      {answers.map((a, i) => {
        const s = statusOf(a);
        return (
          <button
            key={a.questionId}
            role="listitem"
            onClick={() => onJump(i)}
            aria-label={`Question ${i + 1}, ${LABEL[s]}`}
            aria-current={i === current ? "true" : undefined}
            className={cn(
              "relative grid h-10 place-items-center rounded-xl text-sm font-semibold tabular-nums transition hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200",
              STYLE[s],
              i === current && "ring-2 ring-primary-700 ring-offset-2",
            )}
          >
            {i + 1}
            {s === "answered_marked" && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-success-500" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}
