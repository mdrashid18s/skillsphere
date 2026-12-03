"use client";

import { useCatalogFacts } from "@/components/landing/useCatalogFacts";

import { useSite } from "@/contexts/SiteContext";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Atom, BookOpen, Calculator, Code2, Dna, FlaskConical, Globe, GraduationCap, Microscope, Sigma, Trophy } from "lucide-react";
import { LogoMark } from "@/components/common/Logo";
import { Button } from "@/components/common/Button";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { catalogService } from "@/services/catalog.service";
import type { SubjectLevel } from "@/types/auth";
import type { EntranceExam, SchoolClass, Subject } from "@/types/catalog";
import { DEMO_MODE } from "@/utils/config";
import { greetingName } from "@/utils/format";
import { cn } from "@/utils/cn";

const DEFAULT_CLASSES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const DEFAULT_EXAMS = [
  { id: "neet", label: "NEET" },
  { id: "jee-main", label: "JEE Main" },
  { id: "jee-adv", label: "JEE Advanced" },
  { id: "bitsat", label: "BITSAT" },
];

type Track = "class" | "entrance";

const SUBJECT_ICON = {
  atom: Atom,
  flask: FlaskConical,
  sigma: Sigma,
  dna: Dna,
  microscope: Microscope,
  book: BookOpen,
} as const;

const FALLBACK_CHIPS = [
  "bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-200/80",
  "bg-purple-50 text-purple-600 ring-1 ring-inset ring-purple-200/80",
  "bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-200/80",
  "bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200/80",
  "bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200/80",
];

function subjectVisual(sub: Subject, index: number): { chip: string; icon: React.ReactNode } {
  const n = sub.name.toLowerCase();
  if (n.includes("hindi")) {
    return {
      chip: "bg-orange-50 text-orange-600 ring-1 ring-inset ring-orange-200/80",
      icon: <span translate="no" className="font-display text-[18px] font-bold leading-none">अ</span>,
    };
  }
  if (n.includes("urdu")) {
    return {
      chip: "bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200/80",
      icon: <span translate="no" className="font-display text-[21px] font-bold leading-none">ا</span>,
    };
  }
  if (n.includes("sanskrit")) {
    return {
      chip: "bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200/80",
      icon: <span translate="no" className="font-display text-[16px] font-bold leading-none">सं</span>,
    };
  }
  if (n.includes("english")) {
    return {
      chip: "bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-200/80",
      icon: <span translate="no" className="font-display text-[15px] font-bold tracking-tight leading-none">Aa</span>,
    };
  }
  if (n.includes("phys") || sub.icon === "atom") {
    return { chip: "bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-200/80", icon: <Atom className="h-[18px] w-[18px]" /> };
  }
  if (n.includes("chem") || sub.icon === "flask") {
    return { chip: "bg-purple-50 text-purple-600 ring-1 ring-inset ring-purple-200/80", icon: <FlaskConical className="h-[18px] w-[18px]" /> };
  }
  if (n.includes("math") || n.includes("stat") || n.includes("account") || sub.icon === "sigma") {
    const Icon = sub.icon === "sigma" ? Sigma : Calculator;
    return { chip: "bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-200/80", icon: <Icon className="h-[18px] w-[18px]" /> };
  }
  if (n.includes("bio") || n.includes("botan") || n.includes("zool") || sub.icon === "dna") {
    return { chip: "bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200/80", icon: <Dna className="h-[18px] w-[18px]" /> };
  }
  if (n.includes("sci") || sub.icon === "microscope") {
    return { chip: "bg-teal-50 text-teal-600 ring-1 ring-inset ring-teal-200/80", icon: <Microscope className="h-[18px] w-[18px]" /> };
  }
  if (/\b(computer|coding|it|informatics|programming)\b/.test(n)) {
    return { chip: "bg-cyan-50 text-cyan-700 ring-1 ring-inset ring-cyan-200/80", icon: <Code2 className="h-[18px] w-[18px]" /> };
  }
  if (n.includes("social") || n.includes("sst") || n.includes("geo") || n.includes("hist") || n.includes("civics") || n.includes("econ") || n.includes("gk") || n.includes("general")) {
    return { chip: "bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-200/80", icon: <Globe className="h-[18px] w-[18px]" /> };
  }
  const Fallback = SUBJECT_ICON[sub.icon] ?? BookOpen;
  return { chip: FALLBACK_CHIPS[index % FALLBACK_CHIPS.length], icon: <Fallback className="h-[18px] w-[18px]" /> };
}

const LEVEL_OPTIONS: {
  key: SubjectLevel;
  label: string;
  active: string;
}[] = [
    {
      key: "weak",
      label: "Weak",
      active: "border-rose-500 bg-rose-50 text-rose-700 ring-2 ring-rose-500/20",
    },
    {
      key: "average",
      label: "Average",
      active: "border-orange-500 bg-orange-50 text-orange-700 ring-2 ring-orange-500/20",
    },
    {
      key: "expert",
      label: "Expert",
      active: "border-emerald-600 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-500/20",
    },
  ];

export function OnboardingFlow({ onStepChange }: { onStepChange?: (step: number) => void }) {
  const { href } = useSite();
  const { user, profile, updateProfile } = useAuth();
  // Classes and exams come from the database (defaults only until it answers).
  const facts = useCatalogFacts();
  const CLASSES = facts.classLevels ?? DEFAULT_CLASSES;
  const EXAMS = facts.exams ?? DEFAULT_EXAMS;
  const router = useRouter();
  const toast = useToast();

  const [step, setStep] = useState(0);
  const [track, setTrack] = useState<Track | null>(null);
  const [level, setLevel] = useState<number | null>(null);
  const [exam, setExam] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Full DB class & exam records (for fetching subjects by numeric scope ID)
  const [dbClasses, setDbClasses] = useState<SchoolClass[]>([]);
  const [dbExams, setDbExams] = useState<EntranceExam[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [subjectsError, setSubjectsError] = useState(false);
  const [subjectLevels, setSubjectLevels] = useState<Record<string, SubjectLevel>>(() => profile?.subjectLevels ?? {});

  useEffect(() => {
    let alive = true;
    Promise.all([catalogService.classes(), catalogService.exams()])
      .then(([cls, exm]) => {
        if (!alive) return;
        setDbClasses(cls);
        setDbExams(exm);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    onStepChange?.(step);
  }, [step, onStepChange]);

  useEffect(() => {
    if (step !== 0) return;
    const t = setTimeout(() => setStep(1), 2600);
    return () => clearTimeout(t);
  }, [step]);

  const choiceValid = track === "class" ? level !== null : track === "entrance" ? exam !== null : false;
  const examLabel = EXAMS.find((e) => e.id === exam)?.label ?? null;

  const scopeId = useMemo(() => {
    if (track === "class" && level !== null) {
      if (DEMO_MODE) return `class-${level}`;
      return dbClasses.find((c) => c.level === level)?.id ?? null;
    }
    if (track === "entrance" && exam !== null) {
      if (DEMO_MODE) return exam;
      return (
        dbExams.find(
          (e) =>
            e.shortName.toLowerCase() === (examLabel ?? "").toLowerCase() ||
            e.name.toLowerCase() === (examLabel ?? "").toLowerCase() ||
            e.id === exam,
        )?.id ?? null
      );
    }
    return null;
  }, [track, level, exam, examLabel, dbClasses, dbExams]);

  const loadSubjects = async () => {
    if (!track || !scopeId) {
      setSubjects([]);
      return;
    }
    setSubjectsLoading(true);
    setSubjectsError(false);
    try {
      const rows = await catalogService.subjects(track, scopeId);
      setSubjects(rows);
    } catch {
      setSubjects([]);
      setSubjectsError(true);
    } finally {
      setSubjectsLoading(false);
    }
  };

  useEffect(() => {
    if (step === 2) {
      void loadSubjects();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load whenever entering Step 2 or scope changes
  }, [step, track, scopeId]);

  const savePrefs = async () => {
    if (!choiceValid) return;
    setSaving(true);
    try {
      await updateProfile(track === "class" ? { currentClass: level } : { targetExam: examLabel });
      setStep(2);
    } catch (e) {
      toast.error("Couldn’t save your choice", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  const remainingCount = subjects.filter((s) => !subjectLevels[s.id]).length;
  const canFinish = !subjectsLoading && (subjectsError || subjects.length === 0 || remainingCount === 0);

  const saveSubjectLevelsAndFinish = async () => {
    if (!canFinish) return;
    const picked: Record<string, SubjectLevel> = {};
    for (const s of subjects) {
      if (subjectLevels[s.id]) picked[s.id] = subjectLevels[s.id];
    }
    if (Object.keys(picked).length > 0) {
      setSaving(true);
      try {
        await updateProfile({ subjectLevels: { ...(profile?.subjectLevels ?? {}), ...picked } });
      } catch (e) {
        toast.error("Couldn’t save your subject levels", e instanceof Error ? e.message : undefined);
        setSaving(false);
        return;
      }
      setSaving(false);
    }
    router.push(href("/dashboard"));
  };

  return (
    <div className="relative grid min-h-full place-items-center overflow-hidden px-4 py-10 sm:px-5 sm:py-12">
      {step === 0 && (
        <>
          <div className="absolute inset-0 bg-dots opacity-60 [mask-image:radial-gradient(60%_60%_at_50%_40%,black,transparent)]" aria-hidden />
          <div className="pointer-events-none absolute left-1/2 top-1/3 h-[480px] w-[480px] -translate-x-1/2 rounded-full bg-gradient-to-br from-primary-100 via-violet-100 to-accent-100 opacity-60 blur-3xl" aria-hidden />
        </>
      )}
      <div className="relative w-full max-w-2xl">
        <AnimatePresence mode="wait">
          {step === 0 && (
            <motion.div
              key="welcome"
              exit={{ opacity: 0, scale: 0.96 }}
              className="flex flex-col items-center text-center"
              role="status"
            >
              <motion.div initial={{ scale: 0.3, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 14 }} className="relative">
                {[0, 1, 2].map((i) => (
                  <motion.span key={i} className="absolute inset-0 rounded-[22px] border-2 border-primary-300" initial={{ scale: 1, opacity: 0.6 }} animate={{ scale: 2.4, opacity: 0 }} transition={{ duration: 1.8, delay: 0.3 + i * 0.4, repeat: Infinity }} />
                ))}
                <LogoMark className="h-20 w-20" />
              </motion.div>
              <motion.h1 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="mt-10 text-[28px] font-bold text-navy-900 sm:text-[34px]">
                Welcome, {greetingName(user?.name ?? "")}!
              </motion.h1>
              <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.85 }} className="mt-2 text-navy-500">
                Your profile is ready. Let’s set things up for you.
              </motion.p>
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }} className="mt-8">
                <Button size="lg" onClick={() => setStep(1)} rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Let’s get started
                </Button>
              </motion.div>
            </motion.div>
          )}

          {step === 1 && (
            <motion.div key="choose" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} className="rounded-3xl border border-navy-100 bg-white p-6 shadow-2xl sm:p-8">
              <p className="text-sm font-semibold text-primary-700">Step 1 of 2</p>
              <h1 className="mt-1 text-xl font-bold text-navy-900 sm:text-2xl">What are you preparing for?</h1>
              <p className="mt-1 text-sm text-navy-500">This is required — we use it to set up your course and first test. You can change it later from your profile.</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {(
                  [
                    { k: "class", icon: GraduationCap, t: "School curriculum", d: "Class 1 to 12" },
                    { k: "entrance", icon: Trophy, t: "Entrance exam", d: "NEET, JEE, BITSAT…" },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.k}
                    onClick={() => setTrack(o.k)}
                    aria-pressed={track === o.k}
                    className={cn("flex items-center gap-3 rounded-2xl border p-4 text-left transition", track === o.k ? "border-primary-400 bg-primary-50 ring-4 ring-primary-100" : "border-navy-100 hover:border-navy-200 hover:bg-navy-50/60")}
                  >
                    <span className={cn("grid h-10 w-10 place-items-center rounded-xl", track === o.k ? "bg-primary-700 text-white" : "bg-navy-50 text-navy-600")}>
                      <o.icon className="h-5 w-5" />
                    </span>
                    <span>
                      <span className="block font-semibold text-navy-900">{o.t}</span>
                      <span className="block text-xs text-navy-500">{o.d}</span>
                    </span>
                  </button>
                ))}
              </div>

              <AnimatePresence mode="wait">
                {track && (
                  <motion.div key={track} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                    <p className="mb-3 mt-6 text-sm font-medium text-navy-700">{track === "class" ? "Which class are you in?" : "Which exam?"}</p>
                    {track === "class" ? (
                      <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-12">
                        {CLASSES.map((c) => (
                          <button
                            key={c}
                            onClick={() => setLevel(c)}
                            aria-pressed={level === c}
                            className={cn(
                              "h-10 w-full rounded-xl border text-sm font-semibold tabular-nums transition",
                              level === c ? "border-primary-700 bg-primary-700 text-white" : "border-navy-200 text-navy-700 hover:bg-navy-50",
                            )}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {EXAMS.map((e) => (
                          <button
                            key={e.id}
                            onClick={() => setExam(e.id)}
                            aria-pressed={exam === e.id}
                            className={cn(
                              "h-10 rounded-xl border px-4 text-sm font-semibold transition",
                              exam === e.id ? "border-primary-700 bg-primary-700 text-white" : "border-navy-200 text-navy-700 hover:bg-navy-50",
                            )}
                          >
                            {e.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="mt-8 flex items-center justify-between gap-3">
                <p className="text-xs text-navy-500">{choiceValid ? "" : track ? (track === "class" ? "Select your class to continue." : "Select your exam to continue.") : "Choose one to continue."}</p>
                <Button onClick={savePrefs} disabled={!choiceValid} loading={saving} rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Continue
                </Button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div key="subject-levels" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} className="rounded-3xl border border-navy-100 bg-white p-6 shadow-2xl sm:p-8">
              <p className="text-sm font-semibold text-primary-700">Step 2 of 2</p>
              <h1 className="mt-1 text-xl font-bold text-navy-900 sm:text-2xl">How strong are you in each subject?</h1>
              <p className="mt-1 text-sm text-navy-500">
                Select Weak, Average, or Expert for every subject — your test questions will automatically adapt to match.
              </p>

              <div className="scrollbar-thin mt-6 max-h-[470px] space-y-2.5 overflow-y-auto pr-1.5 sm:max-h-[304px]">
                {subjectsLoading ? (
                  [0, 1, 2, 3].map((i) => <div key={i} className="h-[68px] animate-pulse rounded-2xl bg-navy-50" />)
                ) : subjects.length > 0 ? (
                  subjects.map((sub, idx) => {
                    const picked = subjectLevels[sub.id];
                    const vis = subjectVisual(sub, idx);
                    return (
                      <div
                        key={sub.id}
                        className="flex flex-col gap-3 rounded-2xl border border-navy-100 bg-surface/50 px-4 py-3 sm:h-[68px] sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", vis.chip)}>
                            {vis.icon}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-navy-900">{sub.name}</p>
                            <p className="text-xs text-navy-500">
                              {sub.topicCount} {sub.topicCount === 1 ? "topic" : "topics"}
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2 sm:flex sm:shrink-0" role="group" aria-label={`Level for ${sub.name}`}>
                          {LEVEL_OPTIONS.map((opt) => {
                            const active = picked === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setSubjectLevels((prev) => ({ ...prev, [sub.id]: opt.key }))}
                                className={cn(
                                  "h-9 rounded-xl border px-3.5 text-xs font-semibold transition sm:min-w-[84px]",
                                  active
                                    ? opt.active
                                    : "border-navy-200 bg-white text-navy-700 hover:border-navy-300 hover:bg-navy-50",
                                )}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="rounded-2xl bg-gradient-to-br from-primary-50 to-violet-50 p-5 text-left ring-1 ring-primary-100">
                    <p className="text-xs font-semibold uppercase tracking-wide text-primary-700">First Test Challenge</p>
                    <p className="mt-1 font-semibold text-navy-900">
                      Finish one 50-question test to unlock your percentage, topic mastery and personal recommendations.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                <Button variant="ghost" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => setStep(1)} disabled={saving}>
                  Back
                </Button>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
                  <Button variant="outline" onClick={() => router.push(href("/dashboard"))} disabled={saving}>
                    Skip for now
                  </Button>
                  <Button onClick={saveSubjectLevelsAndFinish} disabled={!canFinish} loading={saving} rightIcon={<ArrowRight className="h-4 w-4" />}>
                    Go to dashboard
                  </Button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
