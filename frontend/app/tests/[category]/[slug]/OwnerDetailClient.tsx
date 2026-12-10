"use client";

import { useState, useEffect } from "react";
import { notFound } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Atom,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Crown,
  Dna,
  FileQuestion,
  FlaskConical,
  Languages,
  Layers,
  LayoutDashboard,
  Lock,
  Microscope,
  PlayCircle,
  RotateCcw,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Timer,
} from "lucide-react";
import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { PageHero, useStartFreeTest } from "@/components/landing/TestsPageParts";
import { FreeTestsMeter } from "@/components/subscription/FreeTestsMeter";
import { Button, ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/contexts/AuthContext";
import { publicCatalogService, type FreeTest, type PublicOwnerDetail } from "@/services/publicCatalog.service";
import { subscriptionService, inr } from "@/services/subscription.service";
import type { SubjectIcon } from "@/types/admin";
import type { TestSelection } from "@/types/catalog";
import { ApiError } from "@/types/api";
import { cn } from "@/utils/cn";
import { catalogListPath } from "@/utils/catalogPaths";

const ICONS: Record<SubjectIcon, typeof Atom> = { atom: Atom, flask: FlaskConical, sigma: Sigma, dna: Dna, microscope: Microscope, book: BookOpen };

function selectionFor(d: PublicOwnerDetail, t: FreeTest): TestSelection {
  return d.category === "class"
    ? { category: "class", classId: d.owner.id, subjectId: t.subjectId, topicId: t.topicId, mode: "topic" }
    : { category: "entrance", examId: d.owner.id, subjectId: t.subjectId, topicId: t.topicId, mode: "topic" };
}

function isLanguageSubject(s: { name: string }) {
  const name = s.name.toLowerCase();
  return name.includes("hindi") || name.includes("sanskrit") || name.includes("urdu");
}

function getSubjectBadge(s: { name: string }) {
  const name = s.name.toLowerCase();
  if (name.includes("sanskrit") || name.includes("urdu")) {
    return { label: "Optional Language", color: "bg-purple-50 text-purple-700 border-purple-200" };
  }
  if (name.includes("hindi")) {
    return { label: "Language", color: "bg-amber-50 text-amber-800 border-amber-200" };
  }
  if (name.includes("sst") || name.includes("social")) {
    return { label: "Core SST", color: "bg-emerald-50 text-emerald-800 border-emerald-200" };
  }
  if (name.includes("math")) {
    return { label: "Core Math", color: "bg-blue-50 text-blue-800 border-blue-200" };
  }
  if (name.includes("science") || name.includes("physics") || name.includes("chem") || name.includes("bio")) {
    return { label: "Core Science", color: "bg-indigo-50 text-indigo-800 border-indigo-200" };
  }
  return { label: "Subject", color: "bg-navy-50 text-navy-700 border-navy-200" };
}

function FreeTestCard({
  d,
  t,
  n,
  onStart,
  authed,
  canStart,
  freeRemaining,
  hasActivePlan,
  isTrackMismatch,
}: {
  d: PublicOwnerDetail;
  t: FreeTest;
  n: number;
  onStart: () => void;
  authed: boolean;
  canStart: boolean;
  freeRemaining: number;
  hasActivePlan: boolean;
  isTrackMismatch: boolean;
}) {
  const Icon = ICONS[t.icon] ?? BookOpen;
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: n * 0.05 }}
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border p-3.5 shadow-card transition sm:p-5",
        canStart ? "border-navy-100 bg-white" : "border-navy-100/70 bg-white/70"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "min-w-0 truncate rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider sm:px-2.5 sm:text-[11px]",
            hasActivePlan
              ? "bg-emerald-50 text-emerald-700"
              : canStart
                ? "bg-accent-50 text-accent-700"
                : "bg-navy-100 text-navy-500"
          )}
        >
          {hasActivePlan ? "Package Test" : `Mock Test ${n}`}
        </span>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg icon-chip max-[399px]:hidden sm:h-9 sm:w-9">
          <Icon className="h-4 w-4 sm:h-[18px] sm:w-[18px]" />
        </span>
      </div>
      <p className="mt-3 break-words text-[10.5px] font-semibold uppercase tracking-wider text-navy-400 sm:mt-4 sm:text-xs">
        {d.owner.shortName} · {t.subject}
      </p>
      <p className="mt-1 break-words font-display text-[15px] font-semibold leading-snug text-navy-900 sm:text-[17px]">{t.topic}</p>
      <p className="text-[13px] text-navy-500 sm:text-sm">Topic test</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-navy-500 sm:mt-4 sm:text-xs">
        <span className="inline-flex items-center gap-1 shrink-0">
          <FileQuestion className="h-3.5 w-3.5 shrink-0 text-navy-400" />
          <span className="sm:hidden">{d.rules.totalQuestions} Qs</span>
          <span className="hidden sm:inline">{d.rules.totalQuestions} questions</span>
        </span>
        <span className="hidden text-navy-300 sm:inline">·</span>
        <span className="inline-flex items-center gap-1 shrink-0">
          <Timer className="h-3.5 w-3.5 shrink-0 text-navy-400" /> {d.rules.durationMinutes} min
        </span>
      </div>
      <div className="flex-1" />
      {canStart ? (
        <Button variant="accent" className="mt-4 w-full px-2 font-bold max-sm:gap-1.5 max-sm:text-[13px] sm:mt-5" leftIcon={<PlayCircle className="h-4 w-4" />} onClick={onStart}>
          {hasActivePlan || !authed ? (
            "Start test"
          ) : (
            <>
              <span className="sm:hidden">{`Start (${freeRemaining} left)`}</span>
              <span className="hidden sm:inline">{`Start test (${freeRemaining} left)`}</span>
            </>
          )}
        </Button>
      ) : isTrackMismatch ? (
        <ButtonLink href="#package" variant="outline" className="mt-4 w-full px-2 text-xs max-sm:gap-1.5 sm:mt-5" leftIcon={<Lock className="h-4 w-4" />}>
          <span className="sm:hidden">Unlock</span>
          <span className="hidden sm:inline">Unlock class package</span>
        </ButtonLink>
      ) : (
        <ButtonLink href="#package" variant="outline" className="mt-4 w-full px-2 text-xs max-sm:gap-1.5 sm:mt-5" leftIcon={<Crown className="h-4 w-4" />}>
          <span className="sm:hidden">Unlock</span>
          <span className="hidden sm:inline">Package required · Unlock</span>
        </ButtonLink>
      )}
    </motion.div>
  );
}

/** /classes/{slug} and /tests/entrance/{slug}: syllabus, the free mock tests and the plan. */
export default function OwnerDetailClient({
  category,
  slug,
  initialData = null,
}: {
  category: string;
  slug: string;
  initialData?: PublicOwnerDetail | null;
}) {
  const valid = category === "class" || category === "entrance";
  const { data: d, loading, error, reload } = useAsync(
    () => publicCatalogService.detail(category as "class" | "entrance", slug),
    [category, slug],
    valid,
    initialData
  );
  const { status, user } = useAuth();
  const isAuthed = status === "authenticated";
  const { data: subSummary } = useAsync(() => subscriptionService.summary(), [status], isAuthed);

  const start = useStartFreeTest();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [langFilter, setLangFilter] = useState<"all" | "core" | "hindi" | "sanskrit" | "urdu">("all");
  const [showCustomizer, setShowCustomizer] = useState(false);
  const [deselectedIds, setDeselectedIds] = useState<string[]>([]);

  // Load user's deselected subjects from localStorage
  useEffect(() => {
    if (!slug) return;
    try {
      const saved = localStorage.getItem(`testportal_excluded_subj_${slug}`);
      if (saved) {
        setDeselectedIds(JSON.parse(saved));
      }
    } catch {}
  }, [slug]);

  const toggleSubjectInclusion = (id: string) => {
    setDeselectedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(`testportal_excluded_subj_${slug}`, JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const resetSubjectInclusion = () => {
    setDeselectedIds([]);
    setLangFilter("all");
    try {
      localStorage.removeItem(`testportal_excluded_subj_${slug}`);
    } catch {}
  };

  if (!valid || (error instanceof ApiError && error.status === 404)) notFound();

  const allSubjects = d?.subjects ?? [];
  const hasLanguages = allSubjects.some(isLanguageSubject);

  const visibleSubjects = allSubjects.filter((s) => {
    if (deselectedIds.includes(s.id)) return false;
    if (langFilter === "core") return !isLanguageSubject(s);
    if (langFilter === "hindi") return !isLanguageSubject(s) || s.name.toLowerCase().includes("hindi");
    if (langFilter === "sanskrit") return !isLanguageSubject(s) || s.name.toLowerCase().includes("sanskrit");
    if (langFilter === "urdu") return !isLanguageSubject(s) || s.name.toLowerCase().includes("urdu");
    return true;
  });

  const visibleFreeTests = (d?.freeTests ?? []).filter((t) => !deselectedIds.includes(t.subjectId));

  const listLabel = category === "class" ? "Class-wise tests" : "Entrance exam tests";
  const questionTotal = visibleSubjects.reduce((n, s) => n + s.questionCount, 0);

  const freeRemaining = subSummary?.freeRemaining ?? d?.freeTestLimit ?? 5;
  const freeUsed = subSummary?.freeUsed ?? 0;
  const freeLimit = subSummary?.freeTestLimit ?? d?.freeTestLimit ?? 5;
  const freeTrack = subSummary?.freeTrack ?? null;
  const isTrackMismatch = Boolean(freeTrack && freeTrack !== category);
  const hasActivePlan = Boolean(
    subSummary?.active.some((s) => (category === "class" ? s.classId === d?.owner.id : s.examId === d?.owner.id))
  );
  const canStartTests = hasActivePlan || (freeRemaining > 0 && !isTrackMismatch);

  return (
    <>
      <Navbar />
      <main id="main">
        <PageHero
          crumbs={[{ label: "Home", href: "/" }, { label: listLabel, href: catalogListPath(category === "class" ? "class" : "entrance") }, { label: d?.owner.shortName ?? "…" }]}
          eyebrow={d ? (d.category === "class" ? d.owner.description ?? "Class" : d.owner.conductedBy ? `Conducted by ${d.owner.conductedBy}` : "Entrance exam") : undefined}
          title={d ? (d.category === "class" ? `${d.owner.name} tests` : `${d.owner.shortName} mock tests`) : "Loading…"}
          description={d ? (d.category === "entrance" ? `${d.owner.name}: ${d.owner.description ?? ""}` : `Adaptive tests for every ${d.owner.name} subject and topic, for CBSE, ICSE and State boards.`) : undefined}
        >
          {d && (
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {isAuthed ? (
                <>
                  {hasActivePlan ? (
                    <ButtonLink href="#practice-tests" variant="accent" size="lg" leftIcon={<Crown className="h-4 w-4" />}>
                      Package Active · Practice Tests
                    </ButtonLink>
                  ) : canStartTests ? (
                    <ButtonLink href="#practice-tests" variant="accent" size="lg" leftIcon={<PlayCircle className="h-4 w-4" />}>
                      Start Practice Tests
                    </ButtonLink>
                  ) : isTrackMismatch ? (
                    <ButtonLink href="#package" variant="accent" size="lg" leftIcon={<Lock className="h-4 w-4" />}>
                      Unlock {d.owner.shortName} Package
                    </ButtonLink>
                  ) : (
                    <ButtonLink href="#package" variant="accent" size="lg" leftIcon={<Crown className="h-4 w-4" />}>
                      Upgrade Package
                    </ButtonLink>
                  )}
                  <ButtonLink href="/dashboard" variant="glass" size="lg" leftIcon={<LayoutDashboard className="h-4 w-4" />}>
                    Dashboard
                  </ButtonLink>
                </>
              ) : (
                <ButtonLink href="#practice-tests" variant="accent" size="lg" leftIcon={<PlayCircle className="h-4 w-4" />}>
                  Start Practice Tests
                </ButtonLink>
              )}
              <span className="text-sm text-navy-300">
                {d.subjects.length} subjects · {questionTotal.toLocaleString("en-IN")} questions · {d.rules.totalQuestions} Qs in {d.rules.durationMinutes} min
              </span>
            </div>
          )}
        </PageHero>

        {loading && !d ? (
          <div className="container grid gap-4 py-14 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }, (_, i) => (
              <CardSkeleton key={i} lines={3} />
            ))}
          </div>
        ) : error || !d ? (
          <div className="container py-14">
            <ErrorState message={error?.message ?? "Couldn't load this page."} onRetry={reload} />
          </div>
        ) : (
          <>
            {/* Practice mock tests */}
            <section id="practice-tests" className="scroll-mt-20 py-14 sm:py-16">
              <div className="container">
                {isAuthed ? (
                  <div className="mb-8 rounded-3xl border border-navy-100 bg-white p-6 shadow-card sm:p-8">
                    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-center">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-accent-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-accent-700">
                            Logged in as {user?.name || "Student"}
                          </span>
                          {hasActivePlan ? (
                            <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3.5 w-3.5" /> Full Package Active
                            </span>
                          ) : isTrackMismatch ? (
                            <span className="flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                              <AlertCircle className="h-3.5 w-3.5" /> Track: {freeTrack === "class" ? "Classes" : "Entrance"}
                            </span>
                          ) : canStartTests ? (
                            <span className="flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                              <Sparkles className="h-3.5 w-3.5" /> Practice tests active
                            </span>
                          ) : (
                            <span className="flex items-center gap-1 rounded-full bg-navy-100 px-3 py-1 text-xs font-semibold text-navy-600">
                              Package required
                            </span>
                          )}
                        </div>
                        <h2 className="mt-3 font-display text-2xl font-bold text-navy-900 sm:text-3xl">
                          {hasActivePlan ? `Unlimited Practice for ${d.owner.name}` : `Practice Tests for ${d.owner.name}`}
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-navy-600 sm:text-base">
                          {hasActivePlan
                            ? "Your active package includes practice papers (Set 1–10), chapter mocks and full step-by-step solutions."
                            : "Take topic tests and full mock tests. Your progress, solutions and analytics are saved in your student dashboard."}
                        </p>
                        <div className="mt-5 flex flex-wrap items-center gap-3">
                          <ButtonLink href={`/test/start?category=${category}&${category === "class" ? `classId=${d.owner.id}` : `examId=${d.owner.id}`}`} variant="accent" size="sm" leftIcon={<PlayCircle className="h-4 w-4" />}>
                            Start a test
                          </ButtonLink>
                          <ButtonLink href="/dashboard" variant="outline" size="sm" leftIcon={<LayoutDashboard className="h-4 w-4" />}>
                            Go to Student Dashboard
                          </ButtonLink>
                          {!hasActivePlan && (
                            <ButtonLink href="#package" variant="ghost" size="sm" leftIcon={<Crown className="h-4 w-4 text-accent-600" />}>
                              View {d.owner.shortName} Package
                            </ButtonLink>
                          )}
                        </div>
                      </div>

                      {/* Meter / Visual Stats */}
                      {subSummary && (
                        <div className="rounded-2xl border border-navy-100 bg-surface/60 p-5">
                          <FreeTestsMeter summary={subSummary} compact />
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-600">Practice tests</p>
                      <h2 className="mt-2 font-display text-[26px] font-bold text-navy-900">Practice mock tests</h2>
                      <p className="mt-1 max-w-2xl text-navy-500">
                        Adaptive tests with full explanations and instant result analysis. Create an account to track your progress and score.
                      </p>
                    </div>
                    <ButtonLink href="/signup" variant="outline" rightIcon={<ArrowRight className="h-4 w-4" />}>
                      Create free account
                    </ButtonLink>
                  </div>
                )}

                {visibleFreeTests.length ? (
                  <div className="mt-6 grid grid-cols-2 gap-3 sm:mt-8 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
                    {visibleFreeTests.map((t, i) => (
                      <FreeTestCard
                        key={t.topicId}
                        d={d}
                        t={t}
                        n={i + 1}
                        onStart={() => start(selectionFor(d, t))}
                        authed={isAuthed}
                        canStart={canStartTests}
                        freeRemaining={freeRemaining}
                        hasActivePlan={hasActivePlan}
                        isTrackMismatch={isTrackMismatch}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="mt-8 rounded-2xl border border-navy-100 bg-white p-8 text-center text-sm text-navy-500">
                    {deselectedIds.length > 0
                      ? "No mock tests match your selected subjects. Check custom course settings."
                      : `Questions for ${d.owner.shortName} are being added. Check back soon.`}
                  </p>
                )}
              </div>
            </section>

            {/* Syllabus */}
            <section className="border-y border-navy-100 bg-white py-14 sm:py-16">
              <div className="container">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-600">Syllabus & Curriculum</p>
                    <h2 className="mt-2 font-display text-[26px] font-bold text-navy-900">What you can practise</h2>
                    <p className="mt-1 max-w-2xl text-navy-500">
                      Click any subject card to explore its detailed chapters and topics. Every test is {d.rules.totalQuestions} questions tuned to your level.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const allOpen = visibleSubjects.length > 0 && visibleSubjects.every((s) => open[s.id]);
                        const next: Record<string, boolean> = {};
                        visibleSubjects.forEach((s) => {
                          next[s.id] = !allOpen;
                        });
                        setOpen(next);
                      }}
                      className="rounded-xl border border-navy-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-navy-700 transition hover:bg-navy-50 hover:text-navy-900 cursor-pointer"
                    >
                      {visibleSubjects.length > 0 && visibleSubjects.every((s) => open[s.id]) ? "Collapse all" : "Expand all"}
                    </button>
                    {hasLanguages && (
                      <button
                        type="button"
                        onClick={() => setShowCustomizer((v) => !v)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer",
                          showCustomizer || deselectedIds.length > 0
                            ? "border-accent-400 bg-accent-50 text-accent-800"
                            : "border-navy-200 bg-white text-navy-700 hover:bg-navy-50"
                        )}
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5 text-accent-600" />
                        Customise subjects {deselectedIds.length > 0 && `(${deselectedIds.length} hidden)`}
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional Language / Subject Track Filter Bar */}
                {hasLanguages && (
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-navy-100 bg-surface/60 p-3 sm:p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-navy-500 mr-1">
                        <Languages className="h-4 w-4 text-accent-600" /> Track:
                      </span>
                      <button
                        type="button"
                        onClick={() => setLangFilter("all")}
                        className={cn(
                          "rounded-xl px-3 py-1 text-xs font-semibold transition cursor-pointer",
                          langFilter === "all" ? "bg-navy-900 text-white shadow-sm" : "bg-white text-navy-600 border border-navy-100 hover:bg-navy-50"
                        )}
                      >
                        All Subjects ({allSubjects.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setLangFilter("hindi")}
                        className={cn(
                          "rounded-xl px-3 py-1 text-xs font-semibold transition cursor-pointer",
                          langFilter === "hindi" ? "bg-accent-600 text-navy-950 font-bold shadow-sm" : "bg-white text-navy-600 border border-navy-100 hover:bg-navy-50"
                        )}
                      >
                        Hindi Track
                      </button>
                      <button
                        type="button"
                        onClick={() => setLangFilter("sanskrit")}
                        className={cn(
                          "rounded-xl px-3 py-1 text-xs font-semibold transition cursor-pointer",
                          langFilter === "sanskrit" ? "bg-accent-600 text-navy-950 font-bold shadow-sm" : "bg-white text-navy-600 border border-navy-100 hover:bg-navy-50"
                        )}
                      >
                        Sanskrit Track
                      </button>
                      <button
                        type="button"
                        onClick={() => setLangFilter("urdu")}
                        className={cn(
                          "rounded-xl px-3 py-1 text-xs font-semibold transition cursor-pointer",
                          langFilter === "urdu" ? "bg-accent-600 text-navy-950 font-bold shadow-sm" : "bg-white text-navy-600 border border-navy-100 hover:bg-navy-50"
                        )}
                      >
                        Urdu Track
                      </button>
                      <button
                        type="button"
                        onClick={() => setLangFilter("core")}
                        className={cn(
                          "rounded-xl px-3 py-1 text-xs font-semibold transition cursor-pointer",
                          langFilter === "core" ? "bg-navy-900 text-white shadow-sm" : "bg-white text-navy-600 border border-navy-100 hover:bg-navy-50"
                        )}
                      >
                        Core Only
                      </button>
                    </div>

                    {deselectedIds.length > 0 && (
                      <button
                        type="button"
                        onClick={resetSubjectInclusion}
                        className="flex items-center gap-1 text-xs font-semibold text-accent-700 hover:underline cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" /> Reset all subjects
                      </button>
                    )}
                  </div>
                )}

                {/* Subject Customizer Panel (when opened) */}
                {showCustomizer && (
                  <div className="mt-4 rounded-2xl border border-accent-200 bg-accent-50/40 p-4 sm:p-5 animate-in fade-in duration-200">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-accent-800">Choose Your Course Subjects</p>
                        <p className="text-xs text-navy-600 mt-0.5">
                          Uncheck any optional language or subject that is not part of your school curriculum:
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={resetSubjectInclusion}
                        className="text-xs font-semibold text-navy-500 hover:text-navy-900 cursor-pointer"
                      >
                        Select All
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      {allSubjects.map((s) => {
                        const isIncluded = !deselectedIds.includes(s.id);
                        const badge = getSubjectBadge(s);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleSubjectInclusion(s.id)}
                            className={cn(
                              "flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer",
                              isIncluded
                                ? "border-emerald-300 bg-white text-navy-900 shadow-sm"
                                : "border-navy-200 bg-navy-100/60 text-navy-400 line-through"
                            )}
                          >
                            <span
                              className={cn(
                                "flex h-4 w-4 items-center justify-center rounded border text-[10px]",
                                isIncluded ? "border-emerald-500 bg-emerald-500 text-white" : "border-navy-300 bg-white text-transparent"
                              )}
                            >
                              ✓
                            </span>
                            <span>{s.name}</span>
                            <span className={cn("text-[9px] px-1.5 py-0.5 rounded border font-medium", badge.color)}>
                              {badge.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Subject Cards Grid */}
                {visibleSubjects.length > 0 ? (
                  <div className="mt-6 grid grid-cols-2 items-start gap-3 sm:mt-8 sm:gap-4 lg:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
                    {visibleSubjects.map((s) => {
                      const Icon = ICONS[s.icon] ?? BookOpen;
                      const isOpen = Boolean(open[s.id]);
                      const badge = getSubjectBadge(s);

                      return (
                        <div
                          key={s.id}
                          className={cn(
                            "min-w-0 rounded-2xl border transition-all shadow-card group",
                            isOpen && "max-sm:col-span-2",
                            isOpen
                              ? "border-accent-400 bg-white ring-1 ring-accent-400/30"
                              : "border-navy-100 bg-white hover:border-navy-200 hover:shadow-card-hover"
                          )}
                        >
                          {/* Subject Card Header */}
                          <button
                            type="button"
                            onClick={() => setOpen((o) => ({ ...o, [s.id]: !isOpen }))}
                            aria-expanded={isOpen}
                            className="flex w-full flex-wrap items-start gap-2.5 p-3.5 text-left cursor-pointer sm:flex-nowrap sm:gap-3.5 sm:p-5"
                          >
                            <span className="grid h-9 w-9 place-items-center sm:h-12 sm:w-12 rounded-xl icon-chip shrink-0 group-hover:scale-105 transition-transform">
                              <Icon className="h-5 w-5" />
                            </span>
                            <div className="order-last min-w-0 basis-full sm:order-none sm:basis-auto sm:flex-1">
                              <div className="flex items-center gap-2">
                                <span className={cn("rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider", badge.color)}>
                                  {badge.label}
                                </span>
                              </div>
                              <span className="mt-1 block break-words font-display text-[14.5px] font-bold leading-snug text-navy-900 group-hover:text-accent-700 transition sm:text-base">
                                {s.name}
                              </span>
                              <span className="mt-0.5 block text-[11.5px] text-navy-500 sm:text-xs">
                                {s.topics.length} chapters · {s.questionCount.toLocaleString("en-IN")} questions
                              </span>
                            </div>
                            <div className="ml-auto flex flex-col items-end gap-1 shrink-0">
                              {/* Phones show only the arrow, leaving the subject name room to stay on one or two lines. */}
                              <span className="hidden rounded-lg border border-navy-100 bg-surface px-2 py-1 text-[11px] font-semibold text-navy-600 group-hover:bg-accent-50 group-hover:text-accent-800 transition sm:inline">
                                {isOpen ? "Hide" : "Syllabus"}
                              </span>
                              <ChevronDown
                                className={cn("h-4 w-4 text-navy-400 transition-transform duration-200 mt-1", isOpen && "rotate-180 text-accent-600")}
                              />
                            </div>
                          </button>

                          {/* Detailed Syllabus (expanded only when clicked) */}
                          {isOpen && (
                            <div className="space-y-4 border-t border-navy-100 bg-surface/40 px-5 py-4 rounded-b-2xl animate-in fade-in duration-150">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-navy-400">Chapters (one topic test each):</p>
                              <div className="grid gap-2 sm:grid-cols-2">
                                {s.topics.map((t) => (
                                  <div key={t.id} className="flex items-center gap-2 rounded-xl border border-navy-100/70 bg-white px-3 py-2.5 shadow-xs">
                                    <Layers className="h-4 w-4 shrink-0 text-accent-600" />
                                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-navy-800">{t.name}</span>
                                    {t.questionCount > 0 && <span className="shrink-0 text-[11px] font-semibold text-navy-400">{`${t.questionCount} Qs`}</span>}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-8 rounded-2xl border border-navy-100 bg-surface p-8 text-center">
                    <p className="text-sm font-semibold text-navy-800">No subjects match this filter.</p>
                    <p className="text-xs text-navy-500 mt-1">Some subjects may be deselected in your custom course options.</p>
                    <button
                      type="button"
                      onClick={resetSubjectInclusion}
                      className="mt-4 rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-navy-800 cursor-pointer"
                    >
                      Reset & Show All Subjects
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Plan */}
            {d.plan && (
              <section id="package" className="scroll-mt-20 py-14 sm:py-16">
                <div className="container">
                  <div className="grid items-center gap-8 rounded-3xl bg-navy-900 p-8 text-white sm:p-10 lg:grid-cols-[minmax(0,1fr)_auto]">
                    <div>
                      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-300">
                        <Crown className="h-4 w-4" /> {hasActivePlan ? "Your Active Plan" : "Complete Test Package"}
                      </p>
                      <h2 className="mt-3 font-display text-[28px] font-bold">
                        {d.owner.shortName} package: {d.plan.testCount ? `${d.plan.testCount} tests` : "unlimited tests"} + notes
                      </h2>
                      <ul className="mt-4 grid gap-2 text-sm text-navy-200 sm:grid-cols-2">
                        {[d.plan.testCount ? `${d.plan.testCount} tests on every subject and topic` : "Unlimited tests on every topic", ...d.plan.features, d.plan.durationDays ? `Valid for ${d.plan.durationDays} days` : "No expiry: use the tests at your own pace"].map((f) => (
                          <li key={f} className="flex items-center gap-2">
                            <Check className="h-4 w-4 text-accent-300" /> {f}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-2xl bg-white/[0.06] p-6 text-center ring-1 ring-inset ring-white/10">
                      <p className="font-display text-[40px] font-extrabold leading-none">{inr(d.plan.price)}</p>
                      <p className="mt-1 text-sm text-navy-300">{d.plan.testCount ? `${d.plan.testCount} tests + notes` : "unlimited tests + notes"}</p>
                      {hasActivePlan ? (
                        <ButtonLink href="/student" variant="accent" className="mt-5 w-full" leftIcon={<CheckCircle2 className="h-4 w-4" />}>
                          Active · Open Dashboard
                        </ButtonLink>
                      ) : (
                        <ButtonLink href={isAuthed ? `/subscription?plan=${d.plan.id}` : "/signup"} variant="accent" className="mt-5 w-full" leftIcon={isAuthed ? <Crown className="h-4 w-4" /> : <Lock className="h-4 w-4" />}>
                          {isAuthed ? "Get this package" : "Get Started"}
                        </ButtonLink>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
