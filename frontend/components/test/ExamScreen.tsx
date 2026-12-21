"use client";

import { track } from "@/utils/tracker";
import { flushTestLog, logTest, type TestLogType } from "@/utils/testLog";
import { inFullscreen } from "@/utils/fullscreen";
import { useSite } from "@/contexts/SiteContext";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Bookmark, Crown, Sparkles, ChevronLeft, ChevronRight, Grid3X3, Lock, Send, X } from "lucide-react";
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
import { DEFAULT_MAX_WARNINGS, ExamGuard } from "./ExamGuard";
import { accessBadge } from "@/utils/testAccess";
import { cn } from "@/utils/cn";
import type { OptionKey } from "@/types/test";
import { toggleKey } from "@/utils/answerKeys";
import { withBase } from "@/utils/paths";

/** Mirrors backend testing.offline_window_minutes: how long after time-up offline answers can still sync. */
const OFFLINE_WINDOW_MINUTES = 15;

export function ExamScreen({ attemptId }: { attemptId: string }) {
  const { href } = useSite();
  const router = useRouter();
  const toast = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Questions reported in this sitting (the server's list comes with the attempt).
  const [reportedIds, setReportedIds] = useState<Set<string>>(() => new Set());
  const [timeUp, setTimeUp] = useState(false);
  // Left the test screen: the test is auto-submitted and a popup says why (then the result).
  const leftRef = useRef(false);
  const [left, setLeft] = useState<"submitting" | "done" | null>(null);
  const [leftHow, setLeftHow] = useState<"tab" | "fullscreen">("tab");
  const [openingResult, setOpeningResult] = useState(false);

  const onFinished = useCallback(
    (id: string, auto: boolean) => {
      flushTestLog();
      if (leftRef.current) {
        track({ category: "test", action: "auto_submit_left_window", status: "success", data: { attemptId: id } });
        setLeft("done");
        return;
      }
      if (auto) toast.info("Time’s up", "Your test was submitted automatically.");
      track({ category: "test", action: auto ? "auto_submit" : "submit", status: "success", data: { attemptId: id } });
      router.replace(href(`/results/${id}`));
    },
    [router, toast],
  );

  const s = useExamSession(attemptId, { onFinished });

  // ---- Test log (admin → Test logs): what the student does, with the question number (1-based).
  const log = (type: TestLogType, extra?: { q?: number; data?: Record<string, unknown>; durationMs?: number }) => logTest(attemptId, type, extra);
  /** opt: the whole new answer ("B", or "AC" for a multiple-correct question); null clears it. */
  const choose = (opt: string | null, via: "click" | "keyboard") => {
    const prev = s.answers[s.current]?.selected ?? null;
    if (prev === opt) return;
    s.select(opt);
    log(opt ? "answer_select" : "answer_clear", { q: s.current + 1, data: { option: opt, previous: prev, via } });
  };
  const move = (to: number, via: "next" | "previous" | "palette" | "keyboard") => {
    if (to < 0 || to >= s.answers.length || to === s.current) return;
    log("navigate", { q: to + 1, data: { from: s.current + 1, to: to + 1, via } });
    s.goTo(to);
  };
  const mark = (via: "click" | "keyboard") => {
    const cur = s.answers[s.current];
    if (cur?.selected && !cur.markedForReview) return; // answered: nothing to review (also for the M key)
    const on = !cur?.markedForReview;
    s.toggleMark();
    log(on ? "mark" : "unmark", { q: s.current + 1, data: { via } });
  };
  // The student can submit only after reaching the last question (by Next or by jumping to it from the
  // palette); answering every question isn't required. Remembered across a refresh (visited questions are
  // kept on the device). Time-up and leaving-the-screen submits are not affected.
  const lastIndex = s.answers.length - 1;
  const reachedLast = lastIndex >= 0 && (s.current === lastIndex || !!s.answers[lastIndex]?.visited);
  const openSubmit = (via: "submit_button" | "finish") => {
    if (!reachedLast) return;
    setConfirmOpen(true);
    log("submit_dialog_open", { q: s.current + 1, data: { via, answered: s.counts.answered, unanswered: s.counts.unanswered, marked: s.counts.marked } });
  };

  // Page opened (first time or after a refresh / coming back to it).
  const openedRef = useRef(false);
  useEffect(() => {
    if (openedRef.current || !s.attempt || !s.answers.length) return;
    openedRef.current = true;
    log("opened", { q: s.current + 1, data: { resumed: s.counts.answered > 0 || s.current > 0, answered: s.counts.answered, fullscreen: inFullscreen() } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.attempt, s.answers.length]);

  // Internet lost / back during the test.
  useEffect(() => {
    let offAt = 0;
    const off = () => {
      offAt = Date.now();
      logTest(attemptId, "offline");
    };
    const on = () => logTest(attemptId, "online", offAt ? { durationMs: Date.now() - offAt } : {});
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, [attemptId]);

  const remaining = useCountdown(s.attempt?.expiresAt ?? null, s.attempt?.serverNow ?? null, () => {
    logTest(attemptId, "time_up");
    setTimeUp(true);
    setConfirmOpen(false);
    s.submit(true).catch(() => {
      // Server auto-submits independently; keep retrying until it confirms.
      const retry = setInterval(() => {
        s.submit(true).then(() => clearInterval(retry)).catch(() => undefined);
      }, 5000);
    });
  });

  // Switching tab/app ends the test at once (no warning); so does exiting full screen with no warnings
  // left. Retries until the server confirms (e.g. offline).
  const onLeave = (how: "tab" | "fullscreen") => {
    if (leftRef.current || timeUp || s.submitting) return;
    leftRef.current = true;
    setLeftHow(how);
    setLeft("submitting");
    setConfirmOpen(false);
    s.submit(true, "left_window").catch(() => {
      const retry = setInterval(() => {
        s.submit(true, "left_window").then(() => clearInterval(retry)).catch(() => undefined);
      }, 5000);
    });
  };

  // No resuming: a test opened again on this device (after a reload, or after leaving it) ends at once,
  // as a left-the-screen submit. Not when the super admin turned the screen lock off for the course.
  useEffect(() => {
    if (s.reopened && s.attempt && s.attempt.integrity?.screenLock !== false) onLeave("tab");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.reopened, s.attempt]);

  // Keyboard shortcuts: the option's letter (A–F) or number (1–6) selects it, ←/→ navigate, M mark.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirmOpen || timeUp || left || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
      // Not while a box is open on top (e.g. Report this question).
      if (t.closest?.("[role=dialog]") || document.querySelector("[role=dialog]")) return;
      const press = e.key.toLowerCase();
      const at = /^[1-6]$/.test(press) ? Number(press) - 1 : "abcdef".indexOf(press.length === 1 ? press : "-");
      // Only the letters this question has (2 to 6 options).
      const k: OptionKey | undefined = at >= 0 ? s.attempt?.questions[s.current]?.options[at]?.key : undefined;
      // Multiple correct: the key ticks / unticks that option; single correct: it picks it.
      if (k) choose(s.attempt?.questions[s.current]?.multiple ? toggleKey(s.answers[s.current]?.selected, k) : k, "keyboard");
      else if (e.key === "ArrowRight") move(s.current + 1, "keyboard");
      else if (e.key === "ArrowLeft") move(s.current - 1, "keyboard");
      else if (e.key.toLowerCase() === "m") mark("keyboard");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, confirmOpen, timeUp, left]);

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
    log("submit_confirm", { q: s.current + 1, data: { answered: s.counts.answered, unanswered: s.counts.unanswered, marked: s.counts.marked, secondsLeft: remaining } });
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
      {/* Scrolls on its own when there are many questions. */}
      <div className="mt-4 min-h-0 flex-1 overflow-y-auto scrollbar-thin p-1 pr-2">
        <QuestionPalette
          answers={s.answers}
          current={s.current}
          onJump={(i) => {
            move(i, "palette");
            setPaletteOpen(false);
          }}
        />
      </div>
      <p className="mt-4 text-xs text-navy-400">Shortcuts: A, B, C… select · ← → move · M mark</p>
    </div>
  );

  return (
    // Exactly one screen tall: the page never scrolls; only the question palette (and a very long question) scroll inside.
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-surface">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-navy-100 bg-white">
        <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
          <LogoMark className="h-8 w-8 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 break-words text-[13px] font-semibold leading-tight text-navy-900 sm:line-clamp-none sm:truncate sm:text-sm sm:leading-normal">{s.attempt.title}</p>
            <p className="hidden text-xs text-navy-500 sm:block">
              {s.counts.answered} of {s.attempt.totalQuestions} answered
            </p>
          </div>
          <DemoNotice compact className="hidden md:inline-flex" />
          {s.attempt.access && (
            <span
              className={cn(
                "hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold md:inline-flex",
                s.attempt.access.paidWith === "free" ? (s.attempt.access.freeRemaining === 0 ? "bg-danger-50 text-danger-700" : "bg-success-50 text-success-700") : "bg-accent-50 text-royal-700",
              )}
              title={s.attempt.access.paidWith === "free" && s.attempt.access.freeRemaining === 0 ? "This is your last free test. Please subscribe for more tests." : undefined}
            >
              {s.attempt.access.paidWith === "free" ? <Sparkles className="h-3.5 w-3.5" /> : <Crown className="h-3.5 w-3.5" />}
              {accessBadge(s.attempt.access)}
            </span>
          )}
          <ExamGuard attemptId={attemptId} otherDevice={s.attempt.otherDevice} active={!timeUp && !s.submitting && !left} onLeave={onLeave}
            initialLosses={s.attempt.focusLosses ?? 0}
            screenLock={s.attempt.integrity?.screenLock ?? true}
            maxWarnings={s.attempt.integrity?.maxWarnings ?? DEFAULT_MAX_WARNINGS}
          />
          <ConnectionStatus sync={s.sync} onRetry={() => void s.retrySync()} />
          <ExamTimer remaining={remaining} />
        </div>
        <div className="h-0.5 bg-navy-100">
          <motion.div className="h-full bg-primary-600" animate={{ width: `${(s.counts.answered / s.attempt.totalQuestions) * 100}%` }} />
        </div>
      </header>

      {/* Full width: the question fills the left, the palette the right. */}
      <div className="flex min-h-0 w-full flex-1 gap-6 px-4 py-4 sm:px-6 sm:py-5">
        {/* Main */}
        <main id="main" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="no-hover scrollbar-thin min-h-0 flex-1 overflow-y-auto rounded-3xl border border-navy-100 bg-white p-5 shadow-card sm:p-8">
            <QuestionView
              question={q}
              answer={a}
              onSelect={(opt) => choose(opt, "click")}
              reported={q.reported || reportedIds.has(q.id)}
              onReported={(id) => setReportedIds((prev) => new Set(prev).add(id))}
            />
          </div>

          <div className="mt-4 flex shrink-0 flex-wrap items-center gap-2 sm:gap-3">
            <Button variant="outline" onClick={() => move(s.current - 1, "previous")} disabled={s.current === 0} leftIcon={<ChevronLeft className="h-4 w-4" />}>
              Previous
            </Button>
            <Button
              variant="outline"
              onClick={() => mark("click")}
              // An answered question can't be marked for review (it is already counted as answered).
              disabled={!!a.selected && !a.markedForReview}
              title={a.selected && !a.markedForReview ? "Answered questions don't need review. Clear the answer to mark it for review." : undefined}
              className={cn(a.markedForReview && !a.selected && "border-review-300 bg-review-50 text-review-700 hover:border-review-400 hover:bg-review-100")}
              leftIcon={<Bookmark className={a.markedForReview && !a.selected ? "h-4 w-4 fill-current" : "h-4 w-4"} />}
              aria-pressed={a.markedForReview && !a.selected}
            >
              {a.markedForReview && !a.selected ? "Review later ✓" : "Mark for Review"}
            </Button>
            <Button
              variant="outline"
              className="lg:hidden"
              onClick={() => {
                setPaletteOpen(true);
                log("palette_open", { q: s.current + 1 });
              }}
              leftIcon={<Grid3X3 className="h-4 w-4" />}
            >
              Questions
            </Button>
            <Button className="ml-auto" onClick={() => (isLast ? openSubmit("finish") : move(s.current + 1, "next"))} rightIcon={<ChevronRight className="h-4 w-4" />}>
              {isLast ? "Save & Finish" : "Save & Next"}
            </Button>
          </div>

          <div className="mt-4 flex shrink-0 items-center justify-between rounded-2xl border border-navy-100 bg-white px-5 py-3">
            <p className="text-sm text-navy-500">
              <span className="font-semibold text-navy-900">{s.counts.unanswered}</span> unanswered · <span className="font-semibold text-navy-900">{s.counts.marked}</span> review later
            </p>
            <div className="flex items-center gap-3">
              {!reachedLast && (
                <button
                  type="button"
                  onClick={() => move(lastIndex, "palette")}
                  className="hidden items-center gap-1.5 text-xs font-medium text-navy-500 hover:text-navy-900 hover:underline sm:inline-flex"
                >
                  <Lock className="h-3.5 w-3.5" /> Reach Q{lastIndex + 1} to submit
                </button>
              )}
              <Button
                variant="accent"
                className="font-bold"
                onClick={() => openSubmit("submit_button")}
                disabled={!reachedLast}
                title={reachedLast ? undefined : `Go to the last question (Q${lastIndex + 1}) to submit the test`}
                leftIcon={reachedLast ? <Send className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
              >
                Submit Test
              </Button>
            </div>
          </div>
        </main>

        {/* Right sidebar (desktop) */}
        <aside className="hidden h-full min-h-0 no-hover w-[360px] shrink-0 rounded-3xl xl:w-[420px] border border-navy-100 bg-white p-5 shadow-card lg:block" aria-label="Question palette">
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
            <Button
              variant="outline"
              onClick={() => {
                setConfirmOpen(false);
                log("submit_dialog_cancel", { q: s.current + 1 });
              }}
              disabled={s.submitting}
            >
              Keep working
            </Button>
            <Button variant="accent" className="font-bold" onClick={submitManually} loading={s.submitting} data-autofocus>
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
          <div className="rounded-xl bg-review-50 p-3">
            <dt className="text-xs text-review-700">Review later</dt>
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

      {/* Left the test screen: auto-submitted, with the reason */}
      {left && (
        <div className="fixed inset-0 z-[96] grid place-items-center bg-navy-950/60 p-4 backdrop-blur-sm" role="alertdialog" aria-labelledby="left-title" aria-describedby="left-desc">
          <div className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-2xl">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-danger-50 text-danger-600">
              <AlertTriangle className="h-6 w-6" />
            </span>
            <p id="left-title" className="mt-4 font-display text-lg font-bold text-navy-900">
              Test auto-submitted
            </p>
            <p id="left-desc" className="mt-2 text-sm text-navy-600">
              <b className="text-navy-900">Reason:</b>{" "}
              {leftHow === "fullscreen"
                ? `you exited full screen${(s.attempt.integrity?.maxWarnings ?? DEFAULT_MAX_WARNINGS) > 0 ? ` after all ${s.attempt.integrity?.maxWarnings ?? DEFAULT_MAX_WARNINGS} warnings were used` : ""}`
                : "you left the test screen (another tab or app, or the page was closed or reloaded)"}
              . Your answers up to that moment have been submitted.
            </p>
            {left === "submitting" ? (
              <p className="mt-6 flex items-center justify-center gap-2 text-sm text-navy-500">
                <Spinner className="h-4 w-4" /> {s.sync === "offline" ? "You’re offline. Submitting as soon as the internet is back…" : "Submitting your answers…"}
              </p>
            ) : (
              <Button
                className="mt-6 w-full"
                loading={openingResult}
                onClick={() => {
                  // A full page load: reliable after the tab was hidden, and leaves nothing of the test behind.
                  setOpeningResult(true);
                  window.location.replace(withBase(href(`/results/${attemptId}`)));
                }}
                data-autofocus
              >
                {openingResult ? "Opening result…" : "View result"}
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Time-up overlay */}
      <AnimatePresence>
        {timeUp && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[95] grid place-items-center bg-navy-950/60 backdrop-blur-sm" role="alertdialog" aria-label="Time is up">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className="mx-4 max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl">
              <Spinner className="mx-auto h-8 w-8" />
              <p className="mt-5 font-display text-lg font-semibold text-navy-900">Time’s up</p>
              {s.sync === "offline" ? (
                <p className="mt-1 text-sm text-navy-500">
                  You’re offline. Your answers are saved on this device and will be submitted as soon as the internet is back. Keep this page open and reconnect within {OFFLINE_WINDOW_MINUTES} minutes.
                </p>
              ) : (
                <p className="mt-1 text-sm text-navy-500">Submitting your answers and calculating your result…</p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
