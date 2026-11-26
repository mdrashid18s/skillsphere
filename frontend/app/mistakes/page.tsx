"use client";

import { useState } from "react";
import { CheckCircle2, Lightbulb, RotateCcw, Shuffle, XCircle } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { practiceService, type MistakeItem } from "@/services/extras.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ButtonLink, Button } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { QuestionImage, RichText } from "@/components/common/RichText";
import type { OptionKey } from "@/types/test";
import { cn } from "@/utils/cn";
import { BookmarkButton } from "@/components/test/BookmarkButton";
import { QuestionLangToggle, useQuestionLang } from "@/components/test/QuestionLang";

const DIFF_TONE = { easy: "success", medium: "warning", hard: "danger" } as const;

/** One past mistake: answer it again, then see the right answer and the explanation. */
function MistakeCard({ m, index }: { m: MistakeItem; index: number }) {
  const [pick, setPick] = useState<OptionKey | null>(null);
  const lang = useQuestionLang();
  const done = pick !== null;
  const right = pick === m.correctOption;

  return (
    <article className="rounded-2xl border border-navy-100 bg-white p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-center gap-2 text-xs text-navy-500">
        <span className="font-semibold text-navy-900">Q{index + 1}</span>
        {m.subject && <span>{m.subject}</span>}
        {m.topic && <span>· {m.topic}</span>}
        <BookmarkButton questionId={m.questionId} compact className="ml-auto" />
        <Badge tone={DIFF_TONE[m.difficulty]} className="capitalize">
          {m.difficulty}
        </Badge>
      </div>
      <RichText as="p" text={lang.pick(m.text, m.textHi)} className="mt-3 text-[15px] font-medium leading-relaxed text-navy-900" />
      <QuestionImage src={m.imageUrl} />

      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {m.options.map((o) => {
          const isCorrect = done && o.key === m.correctOption;
          const isWrongPick = done && o.key === pick && !right;
          return (
            <button
              key={o.key}
              type="button"
              disabled={done}
              onClick={() => setPick(o.key)}
              className={cn(
                "flex items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-sm transition",
                isCorrect ? "border-success-500 bg-success-50 text-navy-900" : isWrongPick ? "border-danger-500 bg-danger-50 text-navy-900" : "border-navy-200 bg-white text-navy-700",
                !done && "hover:border-navy-400 hover:bg-surface",
              )}
            >
              <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-bold", isCorrect ? "bg-success-600 text-white" : isWrongPick ? "bg-danger-600 text-white" : "bg-navy-50 text-navy-700")}>{o.key}</span>
              <RichText text={lang.pick(o.text, o.textHi)} className="pt-0.5" />
            </button>
          );
        })}
      </div>

      {done && (
        <div className={cn("mt-4 rounded-xl p-4 text-sm", right ? "bg-success-50" : "bg-surface")}>
          <p className={cn("flex items-center gap-2 font-semibold", right ? "text-success-700" : "text-danger-700")}>
            {right ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
            {right ? "Correct this time. Well done!" : `Not yet. The right answer is ${m.correctOption}.`}
          </p>
          <p className="mt-1 text-xs text-navy-500">In the test you chose {m.selected}.</p>
          {m.explanation && (
            <div className="mt-3 flex gap-2 text-navy-700">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
              <RichText as="div" text={lang.pick(m.explanation, m.explanationHi)} />
            </div>
          )}
          <button type="button" onClick={() => setPick(null)} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-navy-700 hover:text-navy-900">
            <RotateCcw className="h-3.5 w-3.5" /> Try again
          </button>
        </div>
      )}
    </article>
  );
}

export default function MistakesPage() {
  const [subjectId, setSubjectId] = useState<string | undefined>();
  const [seed, setSeed] = useState(0);
  const [shown, setShown] = useState(20);
  const { data, loading, error, reload } = useAsync(() => practiceService.mistakes(subjectId), [subjectId]);
  const items = (data?.items ?? []).slice();
  // Shuffle: order by a hash of (question id, click count), so each click gives a new order.
  const rank = (id: string) => [...`${id}:${seed}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
  if (seed) items.sort((a, b) => rank(a.questionId) - rank(b.questionId));
  const total = data?.subjects.reduce((s, x) => s + x.total, 0) ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Practice"
        title="Mistakes revision"
        description="Questions you got wrong in your tests. Answer them again; the right answer and explanation show after you pick."
        action={
          items.length > 1 ? (
            <div className="flex items-center gap-2">
            <QuestionLangToggle available={items.some((m) => !!m.textHi)} />
            <Button variant="outline" size="sm" leftIcon={<Shuffle className="h-4 w-4" />} onClick={() => setSeed((s) => s + 1)}>
              Shuffle
            </Button>
            </div>
          ) : undefined
        }
      />

      {loading && !data ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <CardSkeleton key={i} lines={4} />
          ))}
        </div>
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load your mistakes."} onRetry={reload} />
      ) : !total ? (
        <EmptyState
          icon={<CheckCircle2 className="h-5 w-5" />}
          title="No mistakes to revise"
          description="Questions you answer wrongly in a test will collect here, so you can practise them again."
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
          {items.slice(0, shown).map((m, i) => (
            <MistakeCard key={`${m.questionId}-${seed}`} m={m} index={i} />
          ))}
          {items.length > shown && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => setShown((n) => n + 20)}>
                Show more ({items.length - shown} left)
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
