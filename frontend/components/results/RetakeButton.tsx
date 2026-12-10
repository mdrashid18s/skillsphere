"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { RotateCcw } from "lucide-react";
import type { TestAttempt, TestSummaryConfig } from "@/types/test";
import { ApiError } from "@/types/api";
import { managedTestService, type PublishedTestItem } from "@/services/managedTest.service";
import { testService } from "@/services/test.service";
import { Button, ButtonLink } from "@/components/common/Button";
import { TestBriefing } from "@/components/test/TestBriefing";
import { useSite } from "@/contexts/SiteContext";
import { useToast } from "@/contexts/ToastContext";
import { enterFullscreen, exitFullscreen } from "@/utils/fullscreen";

/** Why an admin-published test can't be taken again, or null when it can. */
function blockedReason(t: PublishedTestItem): string | null {
  if (t.maxAttempts !== null && (t.attemptsLeft ?? 0) <= 0) return `You have used all ${t.maxAttempts} ${t.maxAttempts === 1 ? "attempt" : "attempts"} of this test.`;
  if (t.studentStatus === "locked") return "This test needs a plan for your course.";
  if (t.studentStatus === "expired") return "This test is closed now.";
  if (t.studentStatus === "upcoming") return "This test hasn’t opened yet.";
  return null;
}

/**
 * "Retake Test" on a result: starts the same test again (same instructions screen as the first time).
 * Admin-published tests: the same paper (if attempts are left). Topic / practice tests: a fresh paper on
 * the same subject and topic. Older test types (no longer offered) open the Start Test page.
 */
export function RetakeButton({ attempt, trigger }: { attempt: TestAttempt | null; /** Own look instead of the button (gets the click handler). */ trigger?: (onClick: () => void) => ReactNode }) {
  const router = useRouter();
  const { href } = useSite();
  const toast = useToast();
  const sel = attempt?.selection;
  const publishedId = attempt?.isAdminManaged ? (attempt.testId ?? (sel as { publishedTestId?: string } | undefined)?.publishedTestId) : undefined;
  const custom = !publishedId && (sel?.mode === "topic" || sel?.mode === "practice" || (!sel?.mode && !!sel?.topicId));

  const [published, setPublished] = useState<PublishedTestItem | null>(null);
  const [config, setConfig] = useState<TestSummaryConfig | null>(null);
  const [briefing, setBriefing] = useState(false);
  const [starting, setStarting] = useState(false);

  // Loaded ahead, so the click can go full screen straight away (browsers allow it only on a click).
  useEffect(() => {
    if (publishedId) {
      managedTestService.getForStudent(publishedId).then(setPublished).catch(() => setPublished(null));
    } else if (custom && sel) {
      testService
        .config(sel.category === "class" ? { classId: sel.classId } : { examId: sel.examId })
        .then(setConfig)
        .catch(() => setConfig({ totalQuestions: attempt?.totalQuestions ?? 50, durationMinutes: attempt?.durationMinutes ?? 60, marksPerQuestion: 4, negativeMarks: 1 }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per result
  }, [publishedId, custom]);

  const screenLock = publishedId ? published?.integrity?.screenLock !== false : config?.screenLock !== false;

  if (!attempt || (!publishedId && !custom)) {
    if (trigger) return <>{trigger(() => router.push(href("/test/start")))}</>;
    return (
      <ButtonLink href={href("/test/start")} size="lg" variant="outline" leftIcon={<RotateCcw className="h-4 w-4" />}>
        Retake Test
      </ButtonLink>
    );
  }

  const open = () => {
    if (publishedId) {
      if (!published) return toast.info("One moment", "Loading the test…");
      const why = blockedReason(published);
      if (why) return toast.info("Can’t retake this test", why);
    }
    if (screenLock) void enterFullscreen();
    setBriefing(true);
  };
  const close = () => {
    setBriefing(false);
    exitFullscreen();
  };

  const begin = async () => {
    if (screenLock) void enterFullscreen();
    setStarting(true);
    try {
      const next = publishedId
        ? await managedTestService.startForStudent(publishedId)
        : await testService.start({ category: sel!.category, classId: sel!.classId, boardId: sel!.boardId, examId: sel!.examId, subjectId: sel!.subjectId, topicId: sel!.topicId, mode: sel!.mode ?? "topic" });
      router.push(href(`/test/${next.id}`));
    } catch (e) {
      setStarting(false);
      setBriefing(false);
      if (e instanceof ApiError && e.code === "attempt_in_progress" && e.errors.attemptId?.[0]) {
        toast.info("You already have a test running — resuming it now.");
        router.push(href(`/test/${e.errors.attemptId[0]}`));
        return;
      }
      exitFullscreen();
      if (e instanceof ApiError && (e.code === "subscription_required" || e.code === "pyq_requires_upgrade")) {
        toast.error("Buy a plan to unlock", e.message);
        const planId = e.errors.planId?.[0];
        router.push(planId ? `/subscription?plan=${planId}` : "/subscription");
      } else {
        toast.error("Couldn’t start the test", e instanceof Error ? e.message : undefined);
      }
    }
  };

  const p = published;
  return (
    <>
      {trigger ? (
        trigger(open)
      ) : (
        <Button size="lg" variant="outline" leftIcon={<RotateCcw className="h-4 w-4" />} onClick={open} disabled={starting}>
          Retake Test
        </Button>
      )}
      <AnimatePresence>
        {briefing &&
          (p ? (
            <TestBriefing
              labels={{}}
              heading={p.title}
              description={p.description}
              details={[
                { k: "Test type", v: p.accessType === "free" ? "Free test" : `Plan test${p.activePlanName ? ` · ${p.activePlanName}` : ""}` },
                { k: "Course", v: p.courseName },
                { k: p.subjects.length > 1 ? "Subjects" : "Subject", v: p.subjects.join(", ") },
                ...(p.maxAttempts !== null ? [{ k: "Attempts left", v: `${p.attemptsLeft ?? 0} of ${p.maxAttempts}` }] : []),
              ]}
              note={null}
              extraRules={["Every student gets the same questions in the same order, with the same marking."]}
              config={{ totalQuestions: p.totalQuestions, durationMinutes: p.durationMinutes, marksPerQuestion: p.marksPerQuestion, negativeMarks: p.negativeMarks }}
              screenLock={screenLock}
              maxWarnings={p.integrity?.maxWarnings ?? 3}
              starting={starting}
              onBegin={() => void begin()}
              onCancel={close}
            />
          ) : (
            <TestBriefing
              labels={attempt.labels}
              note={sel?.mode === "practice" ? "A new practice paper on the same subject, at the level your marks have reached." : "A new paper on the same topic — the questions can differ from last time."}
              config={config ? { ...config, totalQuestions: attempt.totalQuestions, durationMinutes: attempt.durationMinutes } : null}
              screenLock={screenLock}
              maxWarnings={config?.maxWarnings ?? 3}
              starting={starting}
              onBegin={() => void begin()}
              onCancel={close}
            />
          ))}
      </AnimatePresence>
    </>
  );
}
