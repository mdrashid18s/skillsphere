"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AnswerState, QuestionStatus, SaveAnswerPayload, TestAttempt } from "@/types/test";
import type { TestResult } from "@/types/result";
import { ApiError } from "@/types/api";
import { testService } from "@/services/test.service";
import { readJSON, removeKey, writeJSON } from "@/utils/storage";

export type SyncStatus = "saved" | "saving" | "offline" | "error";

interface LocalSnapshot {
  current: number;
  visited: string[];
  /** Answers not yet acknowledged by the server. */
  pending: Record<string, SaveAnswerPayload>;
}

const snapKey = (id: string) => `ss_exam_${id}`;
/** Tests opened since this page loaded (cleared by a reload). */
const openedThisLoad = new Set<string>();

/** An answered question is always "answered" (green): review later is only for questions without an answer. */
export function statusOf(a: AnswerState): QuestionStatus {
  if (!a.visited && !a.selected && !a.markedForReview) return "not_visited";
  if (a.selected) return "answered";
  if (a.markedForReview) return "marked";
  return "unanswered";
}

interface Options {
  onFinished: (attemptId: string, auto: boolean) => void;
}

/**
 * Owns all exam-time state:
 *  - restores from GET /attempts/{id} + a local snapshot of unsynced answers (survives refresh)
 *  - autosaves each change through a per-question queue with retry/backoff
 *  - hands off to the result page as soon as the server reports the attempt is over
 */
export function useExamSession(attemptId: string, { onFinished }: Options) {
  const [attempt, setAttempt] = useState<TestAttempt | null>(null);
  const [answers, setAnswers] = useState<AnswerState[]>([]);
  const [current, setCurrent] = useState(0);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [sync, setSync] = useState<SyncStatus>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** The test was already open on this device before (reload, or opened again after leaving). */
  const [reopened, setReopened] = useState(false);

  const answersRef = useRef<AnswerState[]>([]);
  const currentRef = useRef(0);
  const pending = useRef<Record<string, SaveAnswerPayload>>({});
  const flushing = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enteredAt = useRef<number>(Date.now());
  const finishedRef = useRef(false);
  /** Server clock minus device clock, so answers are stamped in server time even if the device clock is off. */
  const clockOffset = useRef(0);
  const serverTime = () => new Date(Date.now() + clockOffset.current).toISOString();
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  const persist = useCallback(() => {
    if (finishedRef.current) return;
    const snap: LocalSnapshot = {
      current: currentRef.current,
      visited: answersRef.current.filter((a) => a.visited).map((a) => a.questionId),
      pending: pending.current,
    };
    writeJSON(snapKey(attemptId), snap);
  }, [attemptId]);

  const commit = useCallback(
    (next: AnswerState[]) => {
      answersRef.current = next;
      setAnswers(next);
      persist();
    },
    [persist],
  );

  const finish = useCallback(
    (auto: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      // Nothing is left to sync once the test is over (so leaving the page doesn't ask "Leave site?").
      pending.current = {};
      setSync("saved");
      removeKey(snapKey(attemptId));
      onFinishedRef.current(attemptId, auto);
    },
    [attemptId],
  );

  /* --------------------------------------------------------------- flush */
  const flush = useCallback(async (): Promise<boolean> => {
    if (flushing.current) return false;
    flushing.current = true;
    if (retryTimer.current) clearTimeout(retryTimer.current);
    try {
      while (Object.keys(pending.current).length && !finishedRef.current) {
        const [qid, payload] = Object.entries(pending.current)[0] as [string, SaveAnswerPayload];
        setSync("saving");
        const res = await testService.saveAnswer(attemptId, payload);
        // Drop only if nothing newer was queued for this question meanwhile.
        if (pending.current[qid] === payload) delete pending.current[qid];
        setLastSavedAt(res.savedAt);
        if (res.status !== "in_progress") {
          finish(res.status === "auto_submitted");
          return true;
        }
      }
      setSync("saved");
      return true;
    } catch (e) {
      const offline = e instanceof ApiError && e.status === 0;
      setSync(offline ? "offline" : "error");
      if (!(e instanceof ApiError && (e.status === 404 || e.status === 403))) {
        retryTimer.current = setTimeout(() => void flush(), offline ? 4000 : 8000);
      }
      return false;
    } finally {
      flushing.current = false;
      persist();
    }
  }, [attemptId, finish, persist]);

  /* ---------------------------------------------------------------- load */
  useEffect(() => {
    let cancelled = false;
    testService
      .get(attemptId)
      .then((a) => {
        if (cancelled) return;
        if (a.status !== "in_progress") return finish(a.status === "auto_submitted");
        if (a.serverNow) clockOffset.current = new Date(a.serverNow).getTime() - Date.now();
        const snap = readJSON<LocalSnapshot | null>(snapKey(attemptId), null);
        // A snapshot from an earlier page load means this device already had the test open: it is being
        // opened again (reload, or back after leaving). A remount in the same page load (e.g. the error
        // screen's "Try again") is not.
        setReopened(!!snap && !openedThisLoad.has(attemptId));
        openedThisLoad.add(attemptId);
        pending.current = snap?.pending ?? {};
        const visited = new Set(snap?.visited ?? []);
        const merged = a.answers.map((ans) => {
          const p = pending.current[ans.questionId];
          return {
            ...ans,
            visited: ans.visited || visited.has(ans.questionId),
            ...(p ? { selected: p.selected, markedForReview: p.markedForReview, timeSpent: Math.max(ans.timeSpent, p.timeSpent) } : {}),
          };
        });
        const cur = Math.min(Math.max(0, snap?.current ?? 0), a.questions.length - 1);
        if (merged[cur]) merged[cur] = { ...merged[cur], visited: true };
        currentRef.current = cur;
        setCurrent(cur);
        setAttempt(a);
        commit(merged);
        enteredAt.current = Date.now();
        if (Object.keys(pending.current).length) void flush();
      })
      .catch((e: unknown) => !cancelled && setLoadError(e instanceof ApiError ? e : new ApiError(500, { message: "Could not load the test." })));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId]);

  useEffect(() => {
    const online = () => void flush();
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("online", online);
      if (retryTimer.current) clearTimeout(retryTimer.current);
    };
  }, [flush]);

  /* ------------------------------------------------------------ mutation */
  const queue = useCallback(
    (a: AnswerState) => {
      pending.current[a.questionId] = { questionId: a.questionId, selected: a.selected, markedForReview: a.markedForReview, timeSpent: a.timeSpent, answeredAt: serverTime() };
      void flush();
    },
    [flush],
  );

  const update = useCallback(
    (index: number, patch: Partial<AnswerState>) => {
      const base = answersRef.current[index];
      if (!base || finishedRef.current) return;
      const a: AnswerState = { ...base, ...patch, visited: true };
      const next = [...answersRef.current];
      next[index] = a;
      commit(next);
      queue(a);
    },
    [commit, queue],
  );

  // Choosing an answer clears "review later": the question becomes answered (green).
  // opt: "B", or every ticked option of a multiple-correct question ("AC").
  const select = useCallback((opt: string | null) => update(currentRef.current, opt ? { selected: opt, markedForReview: false } : { selected: null }), [update]);

  // Only a question without an answer can be marked for review.
  const toggleMark = useCallback(() => {
    const a = answersRef.current[currentRef.current];
    if (a && (!a.selected || a.markedForReview)) update(currentRef.current, { markedForReview: !a.markedForReview });
  }, [update]);

  /**
   * Adds the time on the open question to it and queues it to be saved, answered or not (the result
   * shows the time on every question). Called when moving to another question and before submitting.
   */
  const stampTime = useCallback((next: AnswerState[]) => {
    const spent = Math.round((Date.now() - enteredAt.current) / 1000);
    enteredAt.current = Date.now();
    const leaving = next[currentRef.current];
    if (!leaving || spent <= 0) return;
    const updated = { ...leaving, timeSpent: leaving.timeSpent + spent };
    next[currentRef.current] = updated;
    // Keep the time the answer was chosen if it is still waiting to be sent.
    const answeredAt = pending.current[updated.questionId]?.answeredAt ?? serverTime();
    pending.current[updated.questionId] = { questionId: updated.questionId, selected: updated.selected, markedForReview: updated.markedForReview, timeSpent: updated.timeSpent, answeredAt };
  }, []);

  const goTo = useCallback(
    (index: number) => {
      const total = answersRef.current.length;
      if (index < 0 || index >= total || index === currentRef.current) return;
      const next = [...answersRef.current];
      stampTime(next);
      const target = next[index];
      if (target) next[index] = { ...target, visited: true };
      currentRef.current = index;
      setCurrent(index);
      commit(next);
      if (Object.keys(pending.current).length) void flush();
    },
    [commit, flush, stampTime],
  );

  /* -------------------------------------------------------------- submit */
  const submit = useCallback(
    async (auto = false, reason?: "left_window"): Promise<TestResult | null> => {
      if (finishedRef.current) return null;
      setSubmitting(true);
      try {
        // Every answer must reach the server first: wait for a sync already running, then sync the rest.
        // Leaving the screen past the warnings ends the test regardless (the server may already have
        // ended it, and then unsent answers can never sync): send what we can, then submit.
        const leaving = reason === "left_window";
        // The question on screen: its time counts too.
        const stamped = [...answersRef.current];
        stampTime(stamped);
        commit(stamped);
        for (let waited = 0; flushing.current && (!leaving || waited < 3000); waited += 150) await new Promise((r) => setTimeout(r, 150));
        await flush().catch(() => undefined);
        if (finishedRef.current) return null;
        if (!leaving && Object.keys(pending.current).length) throw new ApiError(0, { message: "Some answers haven’t synced yet. Check your internet connection.", code: "unsynced_answers" });
        const result = await testService.submit(attemptId, reason);
        finish(auto || result.status === "auto_submitted");
        return result;
      } catch (e) {
        setSubmitting(false);
        throw e;
      }
    },
    [attemptId, finish, flush, commit, stampTime],
  );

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

  return { attempt, answers, current, loadError, sync, lastSavedAt, submitting, reopened, counts, select, toggleMark, goTo, submit, retrySync: flush };
}
