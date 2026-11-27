"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Crown, GraduationCap, Trophy } from "lucide-react";
import type { TestCategory, TestSelection } from "@/types/catalog";
import { catalogService } from "@/services/catalog.service";
import type { AccessSummary } from "@/types/subscription";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { CategorySelect } from "@/components/test/CategorySelect";
import { ConfigWizard } from "@/components/test/ConfigWizard";
import { FullPageLoader } from "@/components/common/Feedback";
import { queryToSelection } from "@/utils/selection";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/utils/cn";
import { SubscribeBanner } from "@/components/subscription/SubscribeBanner";
import { freeTestsNote } from "@/components/subscription/AccessStatus";

/** Compact strip: free class / entrance tests left and active plans. */
function FreeTestsStrip({ s }: { s: AccessSummary }) {
  const noFree = s.freeRemaining === 0;
  // Free tests over and no package with tests left: ask to subscribe.
  if (noFree && !s.active.length) return <SubscribeBanner pending={s.pending.length > 0} />;
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-navy-100 bg-white p-3 shadow-card no-hover">
      <span className={cn("flex items-center gap-2 rounded-xl px-3 py-2 text-sm", noFree ? "bg-danger-50 text-danger-700" : "bg-surface text-navy-700")}>
        {s.freeTrack === "entrance" ? <Trophy className="h-4 w-4 text-accent-600" /> : <GraduationCap className="h-4 w-4 text-accent-600" />}
        <b className={noFree ? "" : "text-navy-900"}>{s.freeRemaining}</b> of {s.freeTestLimit} free {s.freeTrack ? `${s.freeTrack} ` : ""}tests left
      </span>
      <span className="px-1 text-xs text-navy-500">{noFree ? "Free tests are over. Your package tests are used now." : freeTestsNote(s)}</span>
      {s.active.map((a) => (
        <span key={a.id} className="flex items-center gap-1.5 rounded-xl bg-accent-50 px-3 py-2 text-sm font-semibold text-accent-700">
          <Crown className="h-4 w-4" /> {a.planName} · {a.testsLeft === null ? "unlimited" : `${a.testsLeft} tests left`}
        </span>
      ))}
      <Link href="/subscription" className="ml-auto px-2 text-sm font-semibold text-navy-700 hover:text-navy-900 hover:underline">
        Exam plans →
      </Link>
    </div>
  );
}
function StartTest() {
  const { profile } = useAuth();
  const params = useSearchParams();
  const queryPreset = queryToSelection(params);
  const mode = params.get("mode");

  // The profile keeps the class level and the exam name: resolve them to catalog ids.
  const course = useAsync(async () => {
    if (profile?.currentClass) {
      const c = (await catalogService.classes()).find((x) => x.level === profile.currentClass);
      return c ? { category: "class" as const, id: c.id, name: c.name } : null;
    }
    if (profile?.targetExam) {
      const e = (await catalogService.exams()).find((x) => x.shortName === profile.targetExam || x.name === profile.targetExam);
      return e ? { category: "entrance" as const, id: e.id, name: e.shortName } : null;
    }
    return null;
  }, [profile?.currentClass, profile?.targetExam]);

  // If the URL has a preset, use it. Otherwise preset the student's enrolled course.
  const effectivePreset = useMemo((): TestSelection | null => {
    if (queryPreset) return queryPreset;
    const c = course.data;
    if (!c) return null;
    const m = mode === "mock" || mode === "pattern" || mode === "paper" ? mode : undefined;
    return c.category === "class" ? { category: "class", classId: c.id, mode: m } : { category: "entrance", examId: c.id, mode: m };
  }, [queryPreset, course.data, mode]);

  const [category, setCategory] = useState<TestCategory | null>(effectivePreset?.category ?? null);
  const [usePreset, setUsePreset] = useState(!!effectivePreset);
  const access = useAsync(() => subscriptionService.summary(), []);

  useEffect(() => {
    if (!category && effectivePreset?.category) {
      setCategory(effectivePreset.category);
      setUsePreset(true);
    }
  }, [category, effectivePreset]);

  if (!queryPreset && (course.loading || access.loading)) return <FullPageLoader />;

  return (
    <>
      <PageHeader
        title={category ? "Configure your test" : "Start a test"}
        description={category ? "Narrow it down step by step. You can change any choice from the breadcrumb." : "Choose how you’d like to practise today."}
      />
      {access.data && <FreeTestsStrip s={access.data} />}
      <AnimatePresence mode="wait">
        {!category ? (
          <motion.div key="cat" exit={{ opacity: 0, y: -8 }}>
            <CategorySelect onSelect={setCategory} />
          </motion.div>
        ) : (
          <motion.div key={`wiz-${category}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <ConfigWizard
              category={category}
              initial={usePreset ? effectivePreset : null}
              onChangeCategory={() => {
                setUsePreset(false);
                setCategory(null);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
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
