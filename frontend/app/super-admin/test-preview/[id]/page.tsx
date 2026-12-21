"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bookmark, ChevronLeft, ChevronRight, Eye, Grid3X3, Send, X } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { statusOf } from "@/hooks/useExamSession";
import { managedTestService } from "@/services/managedTest.service";
import { RequireAuth } from "@/components/common/RequireAuth";
import { RequirePermission } from "@/components/admin/AdminShell";
import { LogoMark } from "@/components/common/Logo";
import { Button, ButtonLink } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { ErrorState, FullPageLoader } from "@/components/common/Feedback";
import { ExamTimer } from "@/components/test/ExamTimer";
import { PaletteLegend, QuestionPalette } from "@/components/test/QuestionPalette";
import { QuestionView } from "@/components/test/QuestionView";
import type { AnswerState, OptionKey } from "@/types/test";
import { toggleKey } from "@/utils/answerKeys";
import { cn } from "@/utils/cn";
import { useRouteParams } from "@/hooks/useRouteParams";

/**
 * Admin → Manage Tests → Preview: the test screen exactly as students will see it (same questions, order,
 * options, pictures and layout). Answers stay in this page only: no attempt is made and nothing is saved.
 */
export default function ManagedTestPreviewPage() {
  return (
    <RequireAuth roles={["super_admin", "content_manager", "reviewer"]} fallback="/dashboard">
      <div className="min-h-screen bg-surface">
        <RequirePermission perm="tests">
          <Preview />
        </RequirePermission>
      </div>
    </RequireAuth>
  );
}

function Preview() {
  const { id } = useRouteParams<{ id: string }>();
  const data = useAsync(() => managedTestService.preview(id), [id]);
  const back = `/dashboard/tests/${id}`;

  const [answers, setAnswers] = useState<AnswerState[]>([]);
  const [current, setCurrent] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const [remaining, setRemaining] = useState(0);

  // Fresh, empty answers (as a student starts) whenever the test is loaded.
  useEffect(() => {
    if (!data.data) return;
    setAnswers(data.data.questions.map((q, i) => ({ questionId: q.id, selected: null, markedForReview: false, visited: i === 0, timeSpent: 0 })));
    setCurrent(0);
    setRemaining(data.data.test.durationMinutes * 60);
  }, [data.data]);

  // The clock runs like the real one; at 0 it just stops (nothing is submitted).
  useEffect(() => {
    if (!data.data) return;
    const t = setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(t);
  }, [data.data]);

  const counts = useMemo(() => {
    const c = { answered: 0, unanswered: 0, marked: 0, notVisited: 0 };
    answers.forEach((a) => {
      const s = statusOf(a);
      if (a.selected) c.answered++;
      else c.unanswered++;
      if (s === "marked" || s === "answered_marked") c.marked++;
      if (s === "not_visited") c.notVisited++;
    });
    return c;
  }, [answers]);

  const update = (i: number, patch: Partial<AnswerState>) => setAnswers((prev) => prev.map((a, j) => (j === i ? { ...a, ...patch } : a)));
  const goTo = (i: number) => {
    if (i < 0 || i >= answers.length) return;
    update(i, { visited: true });
    setCurrent(i);
  };
  const select = (k: string | null) => update(current, { selected: k, markedForReview: k ? false : answers[current]?.markedForReview ?? false });
  const toggleMark = () => {
    const a = answers[current];
    if (!a || (a.selected && !a.markedForReview)) return;
    update(current, { markedForReview: !a.markedForReview });
  };

  // Same keyboard shortcuts as the real test: the option's letter (A–F) or number (1–6) selects it, ← → move, M mark.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (submitOpen || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("[role=dialog]")) return;
      const q = data.data?.questions[current];
      const press = e.key.toLowerCase();
      const at = /^[1-6]$/.test(press) ? Number(press) - 1 : "abcdef".indexOf(press.length === 1 ? press : "-");
      const k: OptionKey | undefined = at >= 0 ? q?.options[at]?.key : undefined;
      if (k && q) select(q.multiple ? toggleKey(answers[current]?.selected, k) : k);
      else if (e.key === "ArrowRight") goTo(current + 1);
      else if (e.key === "ArrowLeft") goTo(current - 1);
      else if (e.key.toLowerCase() === "m") toggleMark();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (data.error) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="w-full max-w-md">
          <ErrorState message={data.error.message} onRetry={data.reload} />
          <ButtonLink href={back} variant="ghost" className="mt-4 w-full">
            Back to the test
          </ButtonLink>
        </div>
      </div>
    );
  }
  if (!data.data || answers.length !== data.data.questions.length) {
    if (data.data && data.data.questions.length === 0) {
      return (
        <div className="grid min-h-screen place-items-center p-6">
          <div className="w-full max-w-md">
            <ErrorState message="This test has no active questions yet, so there is nothing to preview." />
            <ButtonLink href={back} variant="ghost" className="mt-4 w-full">
              Back to the test
            </ButtonLink>
          </div>
        </div>
      );
    }
    return <FullPageLoader label="Loading the preview…" />;
  }

  const { test, questions } = data.data;
  const q = questions[current];
  const a = answers[current];
  if (!q || !a) return <FullPageLoader />;
  const isLast = current === questions.length - 1;
  const lastIndex = questions.length - 1;
  const reachedLast = current === lastIndex || !!answers[lastIndex]?.visited;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="rounded-2xl bg-navy-50 p-4">
        <PaletteLegend counts={counts} />
      </div>
      <div className="mt-4 min-h-0 flex-1 overflow-y-auto scrollbar-thin p-1 pr-2">
        <QuestionPalette
          answers={answers}
          current={current}
          onJump={(i) => {
            goTo(i);
            setPaletteOpen(false);
          }}
        />
      </div>
      <p className="mt-4 text-xs text-navy-400">Shortcuts: A, B, C… select · ← → move · M mark</p>
    </div>
  );

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-surface">
      {/* What this is: only the admin sees this strip. */}
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 bg-royal-700 px-4 py-2 text-sm text-white sm:px-6">
        <Eye className="h-4 w-4 shrink-0" aria-hidden />
        <p className="min-w-0 flex-1">
          <b>Preview</b> — this is how students will see this test. Try it freely: nothing is saved and no attempt is made.
          {test.status !== "published" && <span className="ml-1 opacity-80">(Not published yet.)</span>}
        </p>
        <ButtonLink href={back} size="sm" variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20" leftIcon={<X className="h-3.5 w-3.5" />}>
          Close preview
        </ButtonLink>
      </div>

      <header className="sticky top-0 z-30 shrink-0 border-b border-navy-100 bg-white">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          <LogoMark className="h-8 w-8 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 break-words text-[13px] font-semibold leading-tight text-navy-900 sm:line-clamp-none sm:truncate sm:text-sm sm:leading-normal">{test.title}</p>
            <p className="hidden text-xs text-navy-500 sm:block">
              {counts.answered} of {test.totalQuestions} answered
            </p>
          </div>
          <span className="hidden rounded-lg bg-navy-50 px-2.5 py-1.5 text-xs font-semibold text-navy-600 md:inline-flex">
            +{test.marksPerQuestion} / {test.negativeMarks > 0 ? `−${test.negativeMarks}` : "no negative"} · {test.integrity.screenLock ? "Screen lock on" : "Screen lock off"}
          </span>
          <ExamTimer remaining={remaining} />
        </div>
        <div className="h-0.5 bg-navy-100">
          <motion.div className="h-full bg-primary-600" animate={{ width: `${(counts.answered / Math.max(1, test.totalQuestions)) * 100}%` }} />
        </div>
      </header>

      <div className="flex min-h-0 w-full flex-1 gap-6 px-4 py-4 sm:px-6 sm:py-5">
        <main id="main" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="no-hover scrollbar-thin min-h-0 flex-1 overflow-y-auto rounded-3xl border border-navy-100 bg-white p-5 shadow-card sm:p-8">
            <QuestionView question={q} answer={a} onSelect={select} preview />
          </div>

          <div className="mt-4 flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
            <Button variant="outline" onClick={() => goTo(current - 1)} disabled={current === 0} leftIcon={<ChevronLeft className="h-4 w-4" />}>
              Previous
            </Button>
            <Button
              variant="outline"
              onClick={toggleMark}
              disabled={!!a.selected && !a.markedForReview}
              className={cn(a.markedForReview && !a.selected && "border-review-300 bg-review-50 text-review-700 hover:border-review-400 hover:bg-review-100")}
              leftIcon={<Bookmark className={a.markedForReview && !a.selected ? "h-4 w-4 fill-current" : "h-4 w-4"} />}
              aria-pressed={a.markedForReview && !a.selected}
            >
              {a.markedForReview && !a.selected ? "Review later ✓" : "Mark for Review"}
            </Button>
            <Button variant="outline" className="lg:hidden" onClick={() => setPaletteOpen(true)} leftIcon={<Grid3X3 className="h-4 w-4" />}>
              Questions
            </Button>
            <Button className="ml-auto" onClick={() => (isLast ? setSubmitOpen(true) : goTo(current + 1))} rightIcon={<ChevronRight className="h-4 w-4" />}>
              {isLast ? "Save & Finish" : "Save & Next"}
            </Button>
          </div>

          <div className="mt-4 flex shrink-0 items-center justify-between rounded-2xl border border-navy-100 bg-white px-5 py-3">
            <p className="text-sm text-navy-500">
              <span className="font-semibold text-navy-900">{counts.unanswered}</span> unanswered · <span className="font-semibold text-navy-900">{counts.marked}</span> review later
            </p>
            <Button variant="accent" className="font-bold" onClick={() => setSubmitOpen(true)} disabled={!reachedLast} leftIcon={<Send className="h-4 w-4" />}>
              Submit Test
            </Button>
          </div>
        </main>

        <aside className="hidden h-full min-h-0 no-hover w-[360px] shrink-0 rounded-3xl xl:w-[420px] border border-navy-100 bg-white p-5 shadow-card lg:block" aria-label="Question palette">
          {sidebar}
        </aside>
      </div>

      <AnimatePresence>
        {paletteOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-navy-950/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setPaletteOpen(false)} />
            <motion.div initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 38 }} className="absolute inset-x-0 bottom-0 flex max-h-[80vh] flex-col rounded-t-3xl bg-white p-5" role="dialog" aria-label="Question palette">
              <div className="mb-4 flex items-center justify-between">
                <p className="font-display font-semibold text-navy-900">All questions</p>
                <button onClick={() => setPaletteOpen(false)} className="rounded-lg p-1.5 text-navy-500 hover:bg-navy-50" aria-label="Close palette">
                  <X className="h-5 w-5" />
                </button>
              </div>
              {sidebar}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Submitting a preview does nothing: it only says so. */}
      <Modal
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="This is only a preview"
        description="Students see a “Submit your test?” box here. In the preview nothing is submitted or saved."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setSubmitOpen(false)}>
              Keep previewing
            </Button>
            <ButtonLink href={back} variant="accent" className="font-bold">
              Close preview
            </ButtonLink>
          </>
        }
      >
        <dl className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-success-50 p-3">
            <dt className="text-xs text-success-700">Answered</dt>
            <dd className="font-display text-xl font-bold text-navy-900">{counts.answered}</dd>
          </div>
          <div className="rounded-xl bg-danger-50 p-3">
            <dt className="text-xs text-danger-700">Unanswered</dt>
            <dd className="font-display text-xl font-bold text-navy-900">{counts.unanswered}</dd>
          </div>
          <div className="rounded-xl bg-review-50 p-3">
            <dt className="text-xs text-review-700">Review later</dt>
            <dd className="font-display text-xl font-bold text-navy-900">{counts.marked}</dd>
          </div>
        </dl>
      </Modal>
    </div>
  );
}
