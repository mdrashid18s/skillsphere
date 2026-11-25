"use client";

import { useCatalogFacts } from "@/components/landing/useCatalogFacts";

import { useSite } from "@/contexts/SiteContext";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, GraduationCap, Trophy } from "lucide-react";
import { LogoMark } from "@/components/common/Logo";
import { Button } from "@/components/common/Button";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { JourneyIllustration } from "./JourneyIllustration";
import { greetingName } from "@/utils/format";
import { catalogService } from "@/services/catalog.service";
import { cn } from "@/utils/cn";

const DEFAULT_CLASSES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const DEFAULT_EXAMS = [
  { id: "neet", label: "NEET" },
  { id: "jee-main", label: "JEE Main" },
  { id: "jee-adv", label: "JEE Advanced" },
  { id: "cuet", label: "CUET" },
  { id: "bitsat", label: "BITSAT" },
];

type Track = "class" | "entrance";

export function OnboardingFlow() {
  const { href } = useSite();
  const { user, updateProfile } = useAuth();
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

  useEffect(() => {
    if (step !== 0) return;
    const t = setTimeout(() => setStep(1), 2600);
    return () => clearTimeout(t);
  }, [step]);

  const choiceValid = track === "class" ? level !== null : track === "entrance" ? exam !== null : false;

  const savePrefs = async () => {
    if (!choiceValid) return;
    setSaving(true);
    try {
      await updateProfile(track === "class" ? { currentClass: level } : { targetExam: EXAMS.find((e) => e.id === exam)?.label ?? null });
      setStep(2);
    } catch (e) {
      toast.error("Couldn’t save your choice", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  /** Resolve the real catalog id (works for both demo and Laravel ids) and deep-link the wizard. */
  const startFirstTest = async () => {
    try {
      if (track === "class" && level) {
        const c = (await catalogService.classes()).find((x) => x.level === level);
        if (c) return router.push(href(`/test/start?category=class&classId=${encodeURIComponent(c.id)}`));
      } else if (track === "entrance" && exam) {
        const label = EXAMS.find((e) => e.id === exam)?.label;
        const e = (await catalogService.exams()).find((x) => x.shortName === label);
        if (e) return router.push(href(`/test/start?category=entrance&examId=${encodeURIComponent(e.id)}`));
      }
    } catch {
      /* fall through to the plain wizard */
    }
    router.push(href("/test/start"));
  };

  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-white px-5 py-12">
      <div className="absolute inset-0 bg-dots opacity-60 [mask-image:radial-gradient(60%_60%_at_50%_40%,black,transparent)]" aria-hidden />
      <div className="absolute left-1/2 top-1/3 h-[480px] w-[480px] -translate-x-1/2 rounded-full bg-gradient-to-br from-primary-100 via-violet-100 to-accent-100 opacity-60 blur-3xl" aria-hidden />

      <div className="relative w-full max-w-xl">
        <AnimatePresence mode="wait">
          {step === 0 && (
            <motion.div key="welcome" exit={{ opacity: 0, scale: 0.96 }} className="flex flex-col items-center text-center" role="status">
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
            <motion.div key="choose" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -16 }} className="rounded-3xl border border-navy-100 bg-white p-6 shadow-soft sm:p-8">
              <p className="text-sm font-semibold text-primary-700">Step 1 of 2</p>
              <h1 className="mt-1 text-xl font-bold text-navy-900 sm:text-2xl">What are you preparing for?</h1>
              <p className="mt-1 text-sm text-navy-500">We’ll use this to suggest your first test. You can change it anytime.</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                {(
                  [
                    { k: "class", icon: GraduationCap, t: "School curriculum", d: "Class 1 to 12" },
                    { k: "entrance", icon: Trophy, t: "Entrance exam", d: "NEET, JEE, CUET…" },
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
                    <div className="flex flex-wrap gap-2">
                      {track === "class"
                        ? CLASSES.map((c) => (
                            <button key={c} onClick={() => setLevel(c)} aria-pressed={level === c} className={cn("h-10 min-w-[52px] rounded-xl border px-3 text-sm font-semibold transition", level === c ? "border-primary-700 bg-primary-700 text-white" : "border-navy-200 text-navy-700 hover:bg-navy-50")}>
                              {c}
                            </button>
                          ))
                        : EXAMS.map((e) => (
                            <button key={e.id} onClick={() => setExam(e.id)} aria-pressed={exam === e.id} className={cn("h-10 rounded-xl border px-4 text-sm font-semibold transition", exam === e.id ? "border-primary-700 bg-primary-700 text-white" : "border-navy-200 text-navy-700 hover:bg-navy-50")}>
                              {e.label}
                            </button>
                          ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="mt-8 flex items-center justify-between">
                <button onClick={() => router.push(href("/dashboard"))} className="text-sm font-medium text-navy-500 hover:text-navy-800">
                  Skip for now
                </button>
                <Button onClick={savePrefs} disabled={!choiceValid} loading={saving} rightIcon={<ArrowRight className="h-4 w-4" />}>
                  Continue
                </Button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div key="journey" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-navy-100 bg-white p-6 text-center shadow-soft sm:p-8">
              <p className="text-sm font-semibold text-primary-700">Step 2 of 2</p>
              <h1 className="mt-1 text-xl font-bold text-navy-900 sm:text-2xl">Your learning journey starts here</h1>
              <JourneyIllustration className="mx-auto my-6 w-full max-w-sm" />
              <div className="rounded-2xl bg-gradient-to-br from-primary-50 to-violet-50 p-5 text-left ring-1 ring-primary-100">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary-700">First Test Challenge</p>
                <p className="mt-1 font-semibold text-navy-900">Finish one 50-question test to unlock your skill score, topic mastery and personal recommendations.</p>
              </div>
              <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
                <Button variant="ghost" leftIcon={<ArrowLeft className="h-4 w-4" />} onClick={() => setStep(1)}>
                  Back
                </Button>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button variant="outline" onClick={() => router.push(href("/dashboard"))}>
                    Go to dashboard
                  </Button>
                  <Button onClick={() => void startFirstTest()} rightIcon={<ArrowRight className="h-4 w-4" />}>
                    Start Your First Test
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
