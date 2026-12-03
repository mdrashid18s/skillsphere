"use client";

import { Suspense, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Crown, GraduationCap, Info } from "lucide-react";
import type { TestSelection } from "@/types/catalog";
import { catalogService } from "@/services/catalog.service";
import { courseService } from "@/services/features.service";
import type { AccessSummary } from "@/types/subscription";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ConfigWizard, type WizardCourse } from "@/components/test/ConfigWizard";
import { ButtonLink } from "@/components/common/Button";
import { FullPageLoader } from "@/components/common/Feedback";
import { queryToSelection } from "@/utils/selection";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { useAuth } from "@/contexts/AuthContext";
import { SubscribeBanner } from "@/components/subscription/SubscribeBanner";
import { freeTestsNote } from "@/components/subscription/AccessStatus";

/** Compact strip: free tests message (with tooltip icon) and active packages. */
function FreeTestsStrip({ s }: { s: AccessSummary }) {
  const noFree = s.freeRemaining <= 0;
  const hasPackages = s.active.length > 0;
  // Free tests over and no package with tests left: ask to subscribe.
  if (noFree && !hasPackages) return <SubscribeBanner pending={s.pending.length > 0} />;

  const freeWord = s.freeRemaining === 1 ? "test" : "tests";
  const tip = freeTestsNote(s);

  return (
    <div className="mb-6 flex flex-col gap-2 rounded-2xl border border-navy-100 bg-white p-3 shadow-card no-hover">
      <div className="flex flex-wrap items-center gap-2">
        {!noFree && (
          <span className="inline-flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm text-navy-700">
            <GraduationCap className="h-4 w-4 shrink-0 text-royal-600" />
            <span>
              {hasPackages ? (
                <>
                  Your <b className="text-navy-900">{s.freeRemaining}</b> free {freeWord} added to your package
                </>
              ) : (
                <>
                  You have <b className="text-navy-900">{s.freeRemaining}</b> free {freeWord} out of{" "}
                  <b className="text-navy-900">{s.freeTestLimit}</b>
                </>
              )}
            </span>
            <span
              className="group/tip relative inline-flex shrink-0 cursor-help items-center text-navy-400 transition-colors hover:text-navy-700 focus:text-navy-700 focus:outline-none"
              tabIndex={0}
              title={tip}
              aria-label={tip}
            >
              <Info className="h-3.5 w-3.5" />
              <span className="pointer-events-none invisible absolute left-1/2 top-full z-20 mt-2 w-64 -translate-x-1/2 rounded-xl border border-navy-100 bg-white px-3 py-2 text-xs font-normal leading-relaxed text-navy-600 opacity-0 shadow-soft transition group-hover/tip:visible group-hover/tip:opacity-100 group-focus/tip:visible group-focus/tip:opacity-100">
                {tip}
              </span>
            </span>
          </span>
        )}
        {s.active.map((a) => (
          <span key={a.id} className="flex items-center gap-1.5 rounded-xl bg-accent-50 px-3 py-2 text-sm font-semibold text-royal-700">
            <Crown className="h-4 w-4" /> {a.planName} · {a.testsLeft === null ? "unlimited" : `${a.testsLeft} tests left`}
          </span>
        ))}
        <Link href="/subscription" className="ml-auto px-2 text-sm font-semibold text-navy-700 hover:text-navy-900 hover:underline">
          Exam plans →
        </Link>
      </div>
      {noFree && <p className="px-1 text-xs text-navy-500">Free tests are over. Your package tests are used now.</p>}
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

  return (
    <>
      <PageHeader title="Start a test" description="Pick a test type and subject. Your course comes from your profile." />
      {access.data && <FreeTestsStrip s={access.data} />}
      {!course ? (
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
        <>
          <motion.div key={`${course.category}:${course.id}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <ConfigWizard course={course} initial={initial} />
          </motion.div>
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
