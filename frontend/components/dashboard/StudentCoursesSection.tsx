"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Atom,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  Crown,
  FileClock,
  FlaskConical,
  GraduationCap,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService, inr } from "@/services/subscription.service";
import { Button, ButtonLink } from "@/components/common/Button";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import type { Plan } from "@/types/subscription";
import { cn } from "@/utils/cn";
import { useCatalogFacts } from "@/components/landing/useCatalogFacts";
import { PlanCard } from "@/components/subscription/PlanPicker";

function NoPackages({ name }: { name: string }) {
  return <p className="rounded-2xl border border-dashed border-navy-200 bg-surface/50 p-5 text-center text-xs text-navy-500">Packages for {name} will be available soon.</p>;
}

export function StudentCoursesSection() {
  const { user, profile } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { data: summary, reload } = useAsync(() => subscriptionService.summary(), []);
  const [requestingId, setRequestingId] = useState<string | null>(null);

  const activeSubs = summary?.active ?? [];
  const pendingSubs = summary?.pending ?? [];
  const currentClass = profile?.currentClass ?? null;
  const targetExam = profile?.targetExam ?? null;
  const board = profile?.board ?? null;

  // Find enrolled courses:
  // 1. Any active subscriptions
  // 2. Profile's chosen class
  // 3. Profile's chosen target exam
  const enrolledClass = useMemo(() => {
    const sub = activeSubs.find((s) => s.category === "class");
    if (sub) return { name: sub.planName, level: currentClass ?? 1, fromSub: true, sub };
    if (currentClass) return { name: `Class ${currentClass}`, level: currentClass, fromSub: false };
    return null;
  }, [activeSubs, currentClass]);

  const enrolledExam = useMemo(() => {
    const sub = activeSubs.find((s) => s.category === "entrance");
    if (sub) return { name: sub.planName, fromSub: true, sub };
    if (targetExam) return { name: targetExam, fromSub: false };
    return null;
  }, [activeSubs, targetExam]);

  // Packages tailored ONLY for the student's enrolled course:
  // 3 Tiers: Basic (₹99), Intermediate (₹149), Advance (₹249)
  const availablePlans = summary?.plans ?? [];
  const classPlans = useMemo(() => {
    // A bought package decides the course, even if the profile says something else.
    const sub = activeSubs.find((s) => s.category === "class" && s.classId);
    if (sub) return availablePlans.filter((p) => p.category === "class" && p.classId === sub.classId).sort((a, b) => a.price - b.price);
    if (!currentClass) return [];
    const classRegex = new RegExp(`\\bClass ${currentClass}\\b`, "i");
    const filtered = availablePlans.filter(
      (p) =>
        p.category === "class" &&
        (Number(p.classLevel) === Number(currentClass) || classRegex.test(p.name))
    );
    // Packages and prices come only from the super admin's plans.
    return filtered.sort((a, b) => a.price - b.price);
  }, [availablePlans, currentClass, activeSubs]);

  const examPlans = useMemo(() => {
    const sub = activeSubs.find((s) => s.category === "entrance" && s.examId);
    if (sub) return availablePlans.filter((p) => p.category === "entrance" && p.examId === sub.examId).sort((a, b) => a.price - b.price);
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
  }, [availablePlans, targetExam, activeSubs]);

  const handleRequestPlan = async (p: Plan) => {
    const ok = await confirm({
      title: `Choose ${p.name}?`,
      message: `You are requesting ${p.name} for ${inr(p.price)} (${p.testCount ? `${p.testCount} tests` : "unlimited tests"} with full solutions and practice papers). Confirm to proceed.`,
      confirmLabel: "Confirm & Request",
    });
    if (!ok) return;

    try {
      setRequestingId(p.id);
      await subscriptionService.request(p.id);
      toast.success(
        `${p.name} requested!`,
        "Your package request has been submitted. Your tests will unlock as soon as approved."
      );
      reload();
    } catch (err) {
      toast.error("Could not request plan", err instanceof Error ? err.message : undefined);
    } finally {
      setRequestingId(null);
    }
  };

  const hasCourse = Boolean(enrolledClass || enrolledExam);

  return (
    <div className="space-y-6">
      {/* Section Header with Profile link */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-display text-xl font-bold text-navy-950">
              My Enrolled Course
            </h3>
            {hasCourse && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" /> Active Track
              </span>
            )}
          </div>
          <p className="text-xs text-navy-500">
            {hasCourse
              ? "All your tests, subjects and practice are strictly customized for your chosen curriculum."
              : "Set up your class or entrance exam in My Profile to personalize your tests and dashboard."}
          </p>
        </div>
        <Link
          href="/profile#courses"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-700 hover:text-accent-800 hover:underline"
        >
          Add or Change Course in My Profile <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {/* Case 1: Student has not selected any course yet */}
      {!hasCourse && (
        <div className="rounded-2xl border-2 border-dashed border-accent-300 bg-accent-50/40 p-6 text-center sm:p-8">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-white text-accent-700 shadow-sm border border-accent-200">
            <GraduationCap className="h-6 w-6" />
          </div>
          <h4 className="mt-3 font-display text-lg font-bold text-navy-950">
            Select Your School Class or Entrance Exam
          </h4>
          <p className="mx-auto mt-1 max-w-md text-xs text-navy-600 leading-relaxed">
            Choose your current class (Class 1 to 12) or target competitive entrance exam (NEET, JEE, BITSAT) in your profile. Your dashboard and tests will immediately adapt.
          </p>
          <div className="mt-5">
            <ButtonLink href="/profile#courses" size="sm" variant="accent" className="font-bold shadow-sm">
              Choose Course in My Profile →
            </ButtonLink>
          </div>
        </div>
      )}

      {/* Case 2: Display Enrolled Class Course (Only Class) */}
      {enrolledClass && (
        // Compact: the course on the left, its package card on the right (below on small screens).
        <div className="grid gap-5 rounded-3xl border border-navy-100 bg-white p-5 shadow-card lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent-100 text-navy-950 border border-accent-300">
                <GraduationCap className="h-6 w-6 text-accent-700" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-display text-xl font-bold text-navy-950">
                    {enrolledClass.name}
                  </h4>
                  {board && (
                    <span className="rounded-lg bg-navy-50 px-2.5 py-0.5 text-xs font-semibold text-navy-600">
                      {board}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-navy-500">Complete school curriculum: all core subjects, chapter tests, full mock tests, practice papers &amp; step-by-step solutions.</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <ButtonLink
                href="/test/start"
                size="md"
                variant="accent"
                className="font-bold shadow-soft"
                leftIcon={<PlayCircle className="h-4 w-4" />}
              >
                Start {enrolledClass.name} Test
              </ButtonLink>
            </div>
          </div>

          {/* The class's package card (the same card as Pricing / Subscription; packages are picked inside it). */}
          {classPlans.length ? (
            <PlanCard group={classPlans} tab="class" active={activeSubs} pending={pendingSubs} busy={requestingId} onRequest={handleRequestPlan} actionLabel="Choose plan" compact />
          ) : (
            <NoPackages name={enrolledClass.name} />
          )}
        </div>
      )}

      {/* Case 3: Display Enrolled Entrance Exam Course (Only Exam) */}
      {enrolledExam && (
        <div className="grid gap-5 rounded-3xl border border-navy-100 bg-white p-5 shadow-card lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent-100 text-navy-950 border border-accent-300">
                <Trophy className="h-6 w-6 text-accent-700" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-display text-xl font-bold text-navy-950">
                    {enrolledExam.name}
                  </h4>
                  <span className="rounded-full bg-accent-50 px-2.5 py-0.5 text-[11px] font-bold text-accent-700 border border-accent-200">
                    Competitive Entrance Series
                  </span>
                </div>
                <p className="mt-1 text-xs text-navy-500">
                  Full exam-pattern papers, timed testing, server auto-save, and all-India percentile benchmark.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <ButtonLink
                href="/test/start"
                size="md"
                variant="accent"
                className="font-bold shadow-soft"
                leftIcon={<PlayCircle className="h-4 w-4" />}
              >
                Start {enrolledExam.name} Test
              </ButtonLink>
            </div>
          </div>

          {/* The exam's package card (packages are picked inside it). */}
          {examPlans.length ? (
            <PlanCard group={examPlans} tab="entrance" active={activeSubs} pending={pendingSubs} busy={requestingId} onRequest={handleRequestPlan} actionLabel="Choose plan" compact />
          ) : (
            <NoPackages name={enrolledExam.name} />
          )}
        </div>
      )}
    </div>
  );
}
