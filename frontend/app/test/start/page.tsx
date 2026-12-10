"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Crown, GraduationCap, Layers, Lock, SlidersHorizontal } from "lucide-react";
import type { TestSelection } from "@/types/catalog";
import { catalogService } from "@/services/catalog.service";
import { courseService } from "@/services/features.service";
import type { AccessSummary } from "@/types/subscription";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ConfigWizard, type WizardCourse } from "@/components/test/ConfigWizard";
import { CuratedTestsSection } from "@/components/test/CuratedTestsSection";
import { ButtonLink } from "@/components/common/Button";
import { FullPageLoader } from "@/components/common/Feedback";
import { queryToSelection } from "@/utils/selection";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/utils/cn";

/** Compact strip over the custom test builder: the packages these tests are taken from. */
function PackagesStrip({ s }: { s: AccessSummary }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-navy-100 bg-white p-3 shadow-card no-hover">
      {s.active.map((a) => (
        <span key={a.id} className="flex items-center gap-1.5 rounded-xl bg-accent-50 px-3 py-2 text-sm font-semibold text-royal-700">
          <Crown className="h-4 w-4" /> {a.planName} · {a.testsLeft === null ? "unlimited" : `${a.testsLeft} tests left`}
        </span>
      ))}
      <Link href="/subscription" className="ml-auto px-2 text-sm font-semibold text-navy-700 hover:text-navy-900 hover:underline">
        Exam plans →
      </Link>
    </div>
  );
}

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
        Buy a {courseName} plan to make your own tests on any subject or topic. Until then, take your free tests under Free &amp; Plan Tests.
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

  const course: WizardCourse | null = current ? { category: current.category, id: current.id, name: current.name, boardId: current.category === "class" ? boardId : undefined } : null;
  // The link's subject / topic only apply to its own course.
  const initial = preset && current === linked ? { mode: presetMode, subjectId: preset.subjectId, topicId: preset.topicId } : { mode: presetMode };
  // Custom tests open only with a running package for this course.
  const covered = !!course && (access.data?.active ?? []).some((a) => (course.category === "class" ? a.classId === course.id : a.examId === course.id) && a.testsLeft !== 0);

  return (
    <>
      <PageHeader title="Start a test" description="Attempt Admin-published Free & Paid Plan tests, or start custom topic & practice tests." />

      {/* Phones: the two tabs share one row (equal halves, shorter label for the second). */}
      <div className="mb-6 grid grid-cols-2 gap-1 rounded-2xl border border-navy-100 bg-white p-1 shadow-card sm:inline-flex sm:flex-wrap sm:gap-1.5 sm:p-1.5" role="tablist" aria-label="Test type">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "curated"}
          onClick={() => setTab("curated")}
          className={cn(
            "inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-[13px] font-semibold transition sm:gap-2 sm:px-4 sm:text-sm",
            tab === "curated" ? "bg-navy-900 text-white" : "text-navy-600 hover:bg-surface hover:text-navy-900",
          )}
        >
          <Layers className="h-4 w-4 shrink-0 max-[399px]:hidden" /> Free & Plan Tests
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "custom"}
          onClick={() => setTab("custom")}
          className={cn(
            "inline-flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-[13px] font-semibold transition sm:gap-2 sm:px-4 sm:text-sm",
            tab === "custom" ? "bg-navy-900 text-white" : "text-navy-600 hover:bg-surface hover:text-navy-900",
          )}
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0 max-[399px]:hidden" />
          <span className="sm:hidden">Custom & Practice</span>
          <span className="hidden sm:inline">Custom Topic & Practice</span>
        </button>
      </div>

      {tab === "curated" ? (
        <CuratedTestsSection />
      ) : (
        <>
          {course && covered && access.data && <PackagesStrip s={access.data} />}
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
