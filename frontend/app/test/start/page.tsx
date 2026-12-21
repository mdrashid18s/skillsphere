"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Crown, GraduationCap, Layers, Lock, SlidersHorizontal } from "lucide-react";
import type { TestSelection } from "@/types/catalog";
import { catalogService } from "@/services/catalog.service";
import { courseService } from "@/services/features.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ConfigWizard, type WizardCourse } from "@/components/test/ConfigWizard";
import { CuratedTestsSection } from "@/components/test/CuratedTestsSection";
import { ButtonLink } from "@/components/common/Button";
import { ErrorState, FullPageLoader } from "@/components/common/Feedback";
import { queryToSelection } from "@/utils/selection";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/utils/cn";

/**
 * Custom topic & practice tests come only with a plan for the course; free students take the free
 * tests the admin publishes (the other tab).
 */
function CustomTestsLocked({ courseName, pending, onFreeTests }: { courseName: string; pending: boolean; onFreeTests: () => void }) {
  return (
    <div className="rounded-2xl border border-navy-100 bg-white p-8 text-center shadow-card no-hover">
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-royal-50 text-royal-700 ring-1 ring-inset ring-royal-100">
        <Lock className="h-6 w-6" />
      </span>
      <h2 className="mt-4 font-display text-[17px] font-semibold text-navy-900">Custom topic & practice tests come with a plan</h2>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-navy-500">
        Buy a {courseName} plan to make your own tests on any subject or topic. Until then, take your free tests under Free &amp; Plan.
      </p>
      {pending && <p className="mx-auto mt-3 max-w-md text-xs font-medium text-warning-700">Your plan request is waiting for approval. These tests open as soon as it is active.</p>}
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        <ButtonLink href="/subscription" leftIcon={<Crown className="h-4 w-4" />}>
          Buy a plan to unlock
        </ButtonLink>
        <button
          type="button"
          onClick={onFreeTests}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-navy-200 bg-white px-4 text-sm font-semibold text-navy-800 transition hover:border-navy-300 hover:bg-navy-50"
        >
          <Layers className="h-4 w-4" /> Go to free tests
        </button>
      </div>
    </div>
  );
}
/**
 * Start a test. The course is never chosen here: it is the one set in My Profile (class and board,
 * or entrance exam). A student with more than one course (e.g. a class and an exam) switches between
 * them with the small pills; only their own courses are offered.
 */
function StartTest() {
  const { profile } = useAuth();
  const params = useSearchParams();
  const preset = queryToSelection(params);
  const presetMode = preset?.mode ?? (params.get("mode") === "practice" || params.get("mode") === "topic" ? (params.get("mode") as TestSelection["mode"]) : undefined);
  const [tab, setTab] = useState<"curated" | "custom">(presetMode || preset?.subjectId ? "custom" : "curated");

  const courses = useAsync(() => courseService.mine(), []);
  const boards = useAsync(() => catalogService.boards(), []);
  const access = useAsync(() => subscriptionService.summary(), []);

  // Always the course chosen in My Profile (switched there, never here).
  const mine = courses.data ?? [];
  const current = mine.find((c) => c.active) ?? mine[0];
  const linked = preset && current && preset.category === current.category && (preset.category === "class" ? preset.classId : preset.examId) === current.id ? current : undefined;

  // Class tests follow the board from the profile (first board if none is set).
  const boardId = useMemo(() => {
    const list = boards.data ?? [];
    const want = (profile?.board ?? "").toLowerCase().trim();
    return (list.find((b) => want && (b.name.toLowerCase() === want || b.name.toLowerCase().startsWith(want) || want.startsWith(b.name.toLowerCase()))) ?? list[0])?.id;
  }, [boards.data, profile?.board]);

  if (courses.loading || boards.loading || access.loading) return <FullPageLoader />;
  const firstError = courses.error ?? boards.error ?? access.error;
  if (firstError) {
    return (
      <ErrorState
        message={firstError.message}
        onRetry={() => {
          courses.reload();
          boards.reload();
          access.reload();
        }}
      />
    );
  }

  const course: WizardCourse | null = current ? { category: current.category, id: current.id, name: current.name, boardId: current.category === "class" ? boardId : undefined } : null;
  // The link's subject / topic only apply to its own course.
  const initial = preset && current === linked ? { mode: presetMode, subjectId: preset.subjectId, topicId: preset.topicId } : { mode: presetMode };
  // Custom tests open only with a running package for this course.
  const covered = !!course && (access.data?.active ?? []).some((a) => (course.category === "class" ? a.classId === course.id : a.examId === course.id) && a.testsLeft !== 0);

  return (
    <>
      {/* The two test types as a small toggle at the right of the title. */}
      <PageHeader
        title="Start a test"
        description="Pick a test"
        action={
          <div className="inline-flex gap-0.5 rounded-xl border border-navy-100 bg-white p-0.5 shadow-card sm:gap-1 sm:p-1" role="tablist" aria-label="Test type">
            {(
              [
                ["curated", "Free & Plan", Layers],
                ["custom", "Custom", SlidersHorizontal],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={cn(
                  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-[12px] font-semibold transition min-[360px]:px-2.5 min-[360px]:text-[12.5px] sm:px-3.5 sm:text-[13.5px]",
                  tab === key ? "bg-navy-900 text-white" : "text-navy-600 hover:bg-surface hover:text-navy-900",
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0 max-sm:hidden" /> {label}
              </button>
            ))}
          </div>
        }
      />

      {tab === "curated" ? (
        <CuratedTestsSection />
      ) : (
        <>
          {course && !covered ? (
            <CustomTestsLocked courseName={course.name} pending={(access.data?.pending.length ?? 0) > 0} onFreeTests={() => setTab("curated")} />
          ) : !course ? (
            <div className="rounded-2xl border border-dashed border-navy-200 bg-white p-8 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-royal-50 text-royal-700">
                <GraduationCap className="h-6 w-6" />
              </span>
              <h2 className="mt-4 font-display text-[17px] font-semibold text-navy-900">Choose your class or entrance exam first</h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-navy-500">Set your course in My Profile; your tests follow it.</p>
              <ButtonLink href="/profile#courses" className="mt-5">
                Go to My Profile
              </ButtonLink>
            </div>
          ) : (
            <motion.div key={`${course.category}:${course.id}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <ConfigWizard course={course} initial={initial} />
            </motion.div>
          )}
        </>
      )}
    </>
  );
}

export default function StartTestPage() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <StartTest />
    </Suspense>
  );
}
