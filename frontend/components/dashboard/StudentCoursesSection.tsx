"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  GraduationCap,
  PlayCircle,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { ButtonLink } from "@/components/common/Button";
import { ErrorState, Skeleton } from "@/components/common/Feedback";
import { useToast } from "@/contexts/ToastContext";
import type { Plan, Subscription } from "@/types/subscription";
import { cn } from "@/utils/cn";
import { PlanCard } from "@/components/subscription/PlanPicker";
import { useSection } from "@/utils/section";

function NoPackages({ name }: { name: string }) {
  return (
    <p className="rounded-2xl border border-dashed border-navy-200 bg-white p-5 text-center text-[13px] text-navy-500">
      Packages for {name} will be available soon.
    </p>
  );
}

export function StudentCoursesSection() {
  const { profile } = useAuth();
  const toast = useToast();
  const cart = useCart();
  const router = useRouter();
  const { data: summary, loading: summaryLoading, error: summaryError, reload: reloadSummary } = useAsync(() => subscriptionService.summary(), []);

  const activeSubs = summary?.active ?? [];
  const pendingSubs = summary?.pending ?? [];
  // The Classes site shows only the class and its packages, the Entrance site only the exam.
  const section = useSection();
  const currentClass = section === "entrance" ? null : (profile?.currentClass ?? null);
  const targetExam = section === "class" ? null : (profile?.targetExam ?? null);
  const board = profile?.board ?? null;

  // Packages for the profile's course (sorted cheapest first).
  const availablePlans = summary?.plans ?? [];
  const classPlans = useMemo(() => {
    if (!currentClass) return [];
    const classRegex = new RegExp(`\\bClass ${currentClass}\\b`, "i");
    const filtered = availablePlans.filter(
      (p) =>
        p.category === "class" &&
        (Number(p.classLevel) === Number(currentClass) || classRegex.test(p.name)),
    );
    return filtered.sort((a, b) => a.price - b.price);
  }, [availablePlans, currentClass]);

  const examPlans = useMemo(() => {
    if (!targetExam) return [];
    const targetNorm = targetExam.toLowerCase().trim();
    const targetNoSpace = targetNorm.replace(/\s+/g, "");
    const filtered = availablePlans.filter((p) => {
      if (p.category !== "entrance") return false;
      const nameNorm = p.name.toLowerCase();
      const scopeNorm = (p.scopeName ?? "").toLowerCase();
      return (
        nameNorm.includes(targetNorm) ||
        scopeNorm.includes(targetNorm) ||
        nameNorm.replace(/\s+/g, "").includes(targetNoSpace) ||
        scopeNorm.replace(/\s+/g, "").includes(targetNoSpace)
      );
    });
    return filtered.sort((a, b) => a.price - b.price);
  }, [availablePlans, targetExam]);

  const enrolledClass = useMemo(() => {
    if (!currentClass) return null;
    const classIds = new Set(classPlans.map((p) => p.classId).filter(Boolean));
    const sub = activeSubs.find(
      (s) => s.category === "class" && s.classId && classIds.has(s.classId),
    );
    return sub
      ? { name: sub.planName, level: currentClass, fromSub: true, sub }
      : { name: `Class ${currentClass}`, level: currentClass, fromSub: false, sub: undefined };
  }, [activeSubs, currentClass, classPlans]);

  const enrolledExam = useMemo(() => {
    if (!targetExam) return null;
    const examIds = new Set(examPlans.map((p) => p.examId).filter(Boolean));
    const sub = activeSubs.find(
      (s) => s.category === "entrance" && s.examId && examIds.has(s.examId),
    );
    return sub
      ? { name: sub.planName, fromSub: true, sub }
      : { name: targetExam, fromSub: false, sub: undefined };
  }, [activeSubs, targetExam, examPlans]);

  const handleRequestPlan = async (p: Plan) => {
    cart.add(p);
    toast.success(`${p.name} added to cart`, "Apply a coupon and pay from your cart.");
    router.push("/cart");
  };

  const hasCourse = Boolean(enrolledClass || enrolledExam);
  const showClassPackage = Boolean(enrolledClass && !enrolledClass.fromSub);
  const showExamPackage = Boolean(enrolledExam && !enrolledExam.fromSub);
  const showPackages = showClassPackage || showExamPackage;

  return (
    <section className="space-y-4" aria-labelledby="enrolled-course-title">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="enrolled-course-title"
              className="font-display text-[17px] font-semibold tracking-[-0.01em] text-navy-900"
            >
              My enrolled course
            </h2>
            {hasCourse && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-success-50 px-2 py-0.5 text-[11.5px] font-medium text-success-700 ring-1 ring-inset ring-success-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-success-500" aria-hidden />
                Active track
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[13px] text-navy-500">
            {hasCourse
              ? "Your current course"
              : "Pick a course"}
          </p>
        </div>
      </div>

      {!hasCourse && (
        <div className="rounded-2xl border border-dashed border-navy-200 bg-white p-5 text-center">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-royal-50 text-royal-700 ring-1 ring-inset ring-royal-100">
            <GraduationCap className="h-5 w-5" />
          </span>
          <h3 className="mt-3 font-display text-[16px] font-semibold text-navy-900">
            Choose your class or entrance exam
          </h3>
          <p className="mx-auto mt-1 max-w-md text-[13px] leading-relaxed text-navy-500">
            Pick your current class (1 to 12) or a target exam (NEET, JEE, BITSAT) in your profile. Your dashboard and tests adapt straight away.
          </p>
          <ButtonLink href="/profile#courses" className="mt-4" size="sm" rightIcon={<ArrowRight />}>
            Choose course
          </ButtonLink>
        </div>
      )}

      {hasCourse && (
        <div className="space-y-4">
          {/* Compact enrolled course card(s) on top */}
          <div className={cn("grid gap-4", enrolledClass && enrolledExam && "lg:grid-cols-2")}>
            {enrolledClass && (
              <CourseCard
                icon={GraduationCap}
                name={enrolledClass.name}
                tag={board}
                description="Full school syllabus"
                features={[
                  "Topic tests",
                  "Practice tests",
                  "Step-by-step solutions",
                  "Chapter-wise notes",
                ]}
                activeSub={enrolledClass.sub}
              />
            )}

            {enrolledExam && (
              <CourseCard
                icon={Trophy}
                name={enrolledExam.name}
                tag="Entrance exam"
                description="Timed exam-pattern tests"
                features={[
                  "Topic tests",
                  "Practice tests",
                  "Timed with auto-save",
                  "Exam leaderboard",
                ]}
                activeSub={enrolledExam.sub}
              />
            )}
          </div>

          {/* Actual package card(s) neatly below the enrolled course banner */}
          {showPackages && (
            summaryLoading && !summary ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Skeleton className="h-44 rounded-2xl" />
                <Skeleton className="h-44 rounded-2xl" />
              </div>
            ) : summaryError ? (
              <ErrorState message={summaryError.message} onRetry={reloadSummary} />
            ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {showClassPackage && enrolledClass && (
                classPlans.length ? (
                  <PlanCard
                    group={classPlans}
                    tab="class"
                    active={activeSubs}
                    pending={pendingSubs}
                    busy={null}
                    onRequest={handleRequestPlan}
                    actionLabel="Add to cart"
                  />
                ) : (
                  <NoPackages name={enrolledClass.name} />
                )
              )}

              {showExamPackage && enrolledExam && (
                examPlans.length ? (
                  <PlanCard
                    group={examPlans}
                    tab="entrance"
                    active={activeSubs}
                    pending={pendingSubs}
                    busy={null}
                    onRequest={handleRequestPlan}
                    actionLabel="Add to cart"
                  />
                ) : (
                  <NoPackages name={enrolledExam.name} />
                )
              )}
            </div>
            )
          )}
        </div>
      )}
    </section>
  );
}

/** Compact enrolled course header card. */
function CourseCard({
  icon: Icon,
  name,
  tag,
  description,
  features,
  activeSub,
}: {
  icon: LucideIcon;
  name: string;
  tag?: string | null;
  description: string;
  features: string[];
  activeSub?: Subscription;
}) {
  return (
    <div className="tone-indigo tint no-hover flex flex-col overflow-hidden rounded-2xl border bg-white p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-royal-100/70 text-royal-700 ring-1 ring-inset ring-royal-200/70">
          <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="min-w-0 break-words font-display text-[16px] sm:truncate font-semibold tracking-[-0.01em] text-navy-900">
              {name}
            </h3>
            {tag && (
              <span className="shrink-0 rounded-md bg-navy-50 px-1.5 py-px text-[11px] font-medium text-navy-600 ring-1 ring-inset ring-navy-100">
                {tag}
              </span>
            )}
            {activeSub && (
              <span className="shrink-0 rounded-md bg-success-50 px-2 py-px text-[11px] font-semibold text-success-700 ring-1 ring-inset ring-success-500/20">
                {activeSub.testsLeft === null ? "Unlimited tests" : `${activeSub.testsLeft} tests left`}
              </span>
            )}
          </div>
          <p className="line-clamp-2 break-words text-[12.5px] text-navy-500" title={description}>
            {description}
          </p>
        </div>
        <ButtonLink href="/test/start" size="sm" leftIcon={<PlayCircle />} className="w-full shrink-0 sm:w-auto">
          Start test
        </ButtonLink>
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-royal-100/80 pt-2.5">
        {features.map((f) => (
          <li key={f} className="inline-flex items-center gap-1.5 text-[12px] text-navy-600">
            <Check className="h-3.5 w-3.5 text-success-600" strokeWidth={2.5} />
            {f}
          </li>
        ))}
      </ul>
    </div>
  );
}
