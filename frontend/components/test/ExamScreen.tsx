"use client";

import { track } from "@/utils/tracker";
import { useSite } from "@/contexts/SiteContext";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Bookmark, Crown, Sparkles, ChevronLeft, ChevronRight, Grid3X3, Send, X } from "lucide-react";
import { useExamSession } from "@/hooks/useExamSession";
import { useCountdown } from "@/hooks/useCountdown";
import { useToast } from "@/contexts/ToastContext";
import { LogoMark } from "@/components/common/Logo";
import { Button, ButtonLink } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { ErrorState, FullPageLoader, Spinner } from "@/components/common/Feedback";
import { DemoNotice } from "@/components/common/DemoNotice";
import { ExamTimer } from "./ExamTimer";
import { ConnectionStatus } from "./ConnectionStatus";
import { PaletteLegend, QuestionPalette } from "./QuestionPalette";
import { QuestionView } from "./QuestionView";
import { ExamGuard } from "./ExamGuard";
import { accessBadge } from "@/utils/testAccess";
import { cn } from "@/utils/cn";
import type { OptionKey } from "@/types/test";

export function ExamScreen({ attemptId }: { attemptId: string }) {
  const { href } = useSite();
  const router = useRouter();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [timeUp, setTimeUp] = useState(false);

  const onFinished = useCallback(
    (id: string, auto: boolean) => {
      if (auto) toast.info("Time’s up", "Your test was submitted automatically.");
      track({ category: "test", action: auto ? "auto_submit" : "submit", status: "success", data: { attemptId: id } });
      router.replace(href(`/results/${id}`));
    },
    [router, toast],
  );

  const s = useExamSession(attemptId, { onFinished });
  const remaining = useCountdown(s.attempt?.expiresAt ?? null, s.attempt?.serverNow ?? null, () => {
    setTimeUp(true);
    setConfirmOpen(false);
    s.submit(true).catch(() => {
      // Server auto-submits independently; keep retrying until it confirms.
      const retry = setInterval(() => {
        s.submit(true).then(() => clearInterval(retry)).catch(() => undefined);
      }, 5000);
    });
  });

  // Keyboard shortcuts: A–D / 1–4 select, ←/→ navigate, M mark.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmOpen || timeUp || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
      const map: Record<string, OptionKey> = { a: "A", b: "B", c: "C", d: "D", "1": "A", "2": "B", "3": "C", "4": "D" };
      const k = map[e.key.toLowerCase()];
      if (k) s.select(k);
      else if (e.key === "ArrowRight") s.goTo(s.current + 1);
      else if (e.key === "ArrowLeft") s.goTo(s.current - 1);
      else if (e.key.toLowerCase() === "m") s.toggleMark();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s, confirmOpen, timeUp]);

  // Warn before leaving only if something hasn't reached the server yet.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (s.sync !== "saved") e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [s.sync]);

  if (s.loadError) {
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <div className="w-full max-w-md">
          <ErrorState message={s.loadError.message} onRetry={() => window.location.reload()} />
          <ButtonLink href={href("/dashboard")} variant="ghost" className="mt-4 w-full">
            Back to dashboard
          </ButtonLink>
        </div>
      </div>
    );
  }
  if (!s.attempt || !s.answers.length) return <FullPageLoader label="Loading your test…" />;

  const q = s.attempt.questions[s.current];
  const a = s.answers[s.current];
  if (!q || !a) return <FullPageLoader />;
  const isLast = s.current === s.attempt.questions.length - 1;

  const submitManually = async () => {
    try {
      await s.submit(false);
    } catch (e) {
      toast.error("Couldn’t submit yet", e instanceof Error ? e.message : "Check your connection and try again.");
    }
  };

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="rounded-2xl bg-navy-50 p-4">
        <PaletteLegend counts={s.counts} />
      </div>
      <div className="mt-4 flex-1 overflow-y-auto scrollbar-thin pr-1">
        <QuestionPalette
          answers={s.answers}
          current={s.current}
          onJump={(i) => {
            s.goTo(i);
            setPaletteOpen(false);
          }}
        />
      </div>
      <p className="mt-4 text-xs text-navy-400">Shortcuts: A–D select · ← → move · M mark</p>
    </div>
  );

  return (
    <div className="flex min-h-screen flex-col bg-surface">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-navy-100 bg-white">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          <LogoMark className="h-8 w-8 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-navy-900">{s.attempt.title}</p>
            <p className="hidden text-xs text-navy-500 sm:block">
              {s.counts.answered} of {s.attempt.totalQuestions} answered
            </p>
          </div>
          <DemoNotice compact className="hidden md:inline-flex" />
          {s.attempt.access && (
            <span
              className={cn(
                "hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold md:inline-flex",
                s.attempt.access.paidWith === "free" ? (s.attempt.access.freeRemaining === 0 ? "bg-danger-50 text-danger-700" : "bg-success-50 text-success-700") : "bg-accent-50 text-accent-700",
              )}
              title={s.attempt.access.paidWith === "free" && s.attempt.access.freeRemaining === 0 ? "This is your last free test. Please subscribe for more tests." : undefined}
            >
              {s.attempt.access.paidWith === "free" ? <Sparkles className="h-3.5 w-3.5" /> : <Crown className="h-3.5 w-3.5" />}
              {accessBadge(s.attempt.access)}
            </span>
          )}
          <ExamGuard attemptId={attemptId} initialLosses={s.attempt.focusLosses} otherDevice={s.attempt.otherDevice} active={!timeUp && !s.submitting} />
          <ConnectionStatus sync={s.sync} onRetry={() => void s.retrySync()} />
          <ExamTimer remaining={remaining} />
        </div>
        <div className="h-0.5 bg-navy-100">
          <motion.div className="h-full bg-primary-600" animate={{ width: `${(s.counts.answered / s.attempt.totalQuestions) * 100}%` }} />
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6">
        {/* Main */}
        <main id="main" className="flex min-w-0 flex-1 flex-col">
          <div className="no-hover flex-1 rounded-3xl border border-navy-100 bg-white p-5 shadow-card sm:p-8">
            <QuestionView question={q} answer={a} total={s.attempt.totalQuestions} onSelect={s.select} />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 sm:gap-3">
            <Button variant="outline" onClick={() => s.goTo(s.current - 1)} disabled={s.current === 0} leftIcon={<ChevronLeft className="h-4 w-4" />}>
              Previous
            </Button>
            <Button variant={a.markedForReview ? "secondary" : "outline"} onClick={s.toggleMark} leftIcon={<Bookmark className={a.markedForReview ? "h-4 w-4 fill-current" : "h-4 w-4"} />} aria-pressed={a.markedForReview}>
              {a.markedForReview ? "Marked" : "Mark for Review"}
            </Button>
            <Button variant="outline" className="lg:hidden" onClick={() => setPaletteOpen(true)} leftIcon={<Grid3X3 className="h-4 w-4" />}>
              Questions
            </Button>
            <Button className="ml-auto" onClick={() => (isLast ? setConfirmOpen(true) : s.goTo(s.current + 1))} rightIcon={<ChevronRight className="h-4 w-4" />}>
              {isLast ? "Save & Finish" : "Save & Next"}
            </Button>
          </div>

          <div className="mt-6 flex items-center justify-between rounded-2xl border border-navy-100 bg-white px-5 py-4">
            <p className="text-sm text-navy-500">
              <span className="font-semibold text-navy-900">{s.counts.unanswered}</span> unanswered · <span className="font-semibold text-navy-900">{s.counts.marked}</span> marked
            </p>
            <Button variant="danger" onClick={() => setConfirmOpen(true)} leftIcon={<Send className="h-4 w-4" />}>
              Submit Test
            </Button>
          </div>
        </main>

        {/* Right sidebar (desktop) */}
        <aside className="sticky top-[88px] hidden h-[calc(100vh-112px)] no-hover w-[300px] shrink-0 rounded-3xl border border-navy-100 bg-white p-5 shadow-card lg:block" aria-label="Question palette">
          {sidebar}
        </aside>
      </div>

      {/* Palette drawer (mobile/tablet) */}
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

      {/* Submit confirmation */}
      <Modal
        open={confirmOpen}
        onClose={() => !s.submitting && setConfirmOpen(false)}
        locked={s.submitting}
        title="Submit your test?"
        description="You won’t be able to change your answers after submitting."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={s.submitting}>
              Keep working
            </Button>
            <Button variant="danger" onClick={submitManually} loading={s.submitting} data-autofocus>
              Submit now
            </Button>
          </>
        }
      >
        <dl className="grid grid-cols-3 gap-3 text-center">
          <div className="rounded-xl bg-success-50 p-3">
            <dt className="text-xs text-success-700">Answered</dt>
            <dd className="font-display text-xl font-bold text-navy-900">{s.counts.answered}</dd>
          </div>
          <div className="rounded-xl bg-danger-50 p-3">
            <dt className="text-xs text-danger-700">Unanswered</dt>
            <dd className="font-display text-xl font-bold text-navy-900">{s.counts.unanswered}</dd>
          </div>
          <div className="rounded-xl bg-violet-50 p-3">
            <dt className="text-xs text-violet-700">Marked</dt>
            <dd className="font-display text-xl font-bold text-navy-900">{s.counts.marked}</dd>
          </div>
        </dl>
        {s.counts.unanswered > 0 && (
          <p className="mt-4 flex gap-2 rounded-xl bg-warning-50 px-3.5 py-3 text-sm text-warning-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> You still have {s.counts.unanswered} unanswered {s.counts.unanswered === 1 ? "question" : "questions"} and {Math.floor(remaining / 60)} minutes left.
          </p>
        )}
        {s.sync !== "saved" && <p className="mt-3 text-xs text-navy-500">We’ll sync any unsaved answers before submitting.</p>}
      </Modal>

      {/* Time-up overlay */}
      <AnimatePresence>
        {timeUp && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[95] grid place-items-center bg-navy-950/60 backdrop-blur-sm" role="alertdialog" aria-label="Time is up">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className="mx-4 max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl">
              <Spinner className="mx-auto h-8 w-8" />
              <p className="mt-5 font-display text-lg font-semibold text-navy-900">Time’s up</p>
              <p className="mt-1 text-sm text-navy-500">Submitting your answers and calculating your result…</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
