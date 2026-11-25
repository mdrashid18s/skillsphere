"use client";

import { useFillFacts } from "@/components/landing/useCatalogFacts";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, BookOpen, Clock, GraduationCap, Lock, ListChecks, Save, Sparkles, Target, Trophy } from "lucide-react";
import { useSite } from "@/contexts/SiteContext";
import { Greeting } from "./Greeting";
import { ButtonLink } from "@/components/common/Button";
import { Card } from "@/components/common/Card";

const PATHS = [
  {
    category: "class",
    icon: GraduationCap,
    title: "Class-wise test",
    body: "Practise your school syllabus — CBSE, ICSE and State boards.",
    tags: ["Class 1–5", "Class 6–10", "Class 11–12"],
  },
  {
    category: "entrance",
    icon: Trophy,
    title: "Entrance exam test",
    body: "Exam-pattern papers for competitive entrance exams.",
    tags: ["NEET", "JEE Main", "JEE Advanced", "CUET"],
  },
] as const;

const STEPS = [
  { icon: ListChecks, title: "Pick a topic", body: "Choose your class or exam, then subject and topic." },
  { icon: Clock, title: "Answer {q} questions", body: "{m} minutes. Every answer saves automatically." },
  { icon: Target, title: "Get your skill score", body: "See your strengths and what to practise next." },
];

const UNLOCKS = [
  { icon: Target, title: "Skill score", body: "A 0–1000 score, updated after every test." },
  { icon: BookOpen, title: "Topic mastery", body: "Which subtopics are strong and which need work." },
  { icon: Sparkles, title: "Recommendations", body: "Next tests picked from your results." },
];

const rise = (delay = 0) => ({ initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.4 } });

/** Shown until the student completes a first test: everything points at starting that test (no empty charts). */
export function FirstTimeDashboard({ name }: { name: string }) {
  const fill = useFillFacts();
  const { href } = useSite();

  return (
    <div className="space-y-6">
      {/* Card: only the greeting. Everything else sits below it. */}
      <Greeting name={name} />

      <motion.section {...rise(0.04)} className="grid items-center gap-6 rounded-2xl border border-navy-100 bg-white p-6 shadow-card sm:p-7 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <p className="text-xl font-bold text-navy-900 sm:text-2xl">
            Ready for your <span className="text-accent-600">first test?</span>
          </p>
          <p className="mt-2 max-w-lg text-navy-500">One 50-question test is all it takes. We’ll turn your answers into a skill score, your strong topics and a clear next step.</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href={href("/test/start")} size="lg" variant="accent" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Start Your First Test
            </ButtonLink>
            <ButtonLink href={href("/profile")} size="lg" variant="outline">
              Complete your profile
            </ButtonLink>
          </div>
        </div>

        {/* What the first test unlocks. */}
        <div data-card className="rounded-2xl border border-navy-100 bg-surface p-5">
          <div className="flex items-center gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-full border-[5px] border-navy-100 bg-white">
              <Lock className="h-5 w-5 text-accent-600" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent-600">Skill score</p>
              <p className="mt-0.5 font-display text-base font-semibold text-navy-900">Unlocks after your first test</p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
            {[
              ["50", "questions"],
              ["60", "minutes"],
              ["Auto", "saved"],
            ].map(([v, l]) => (
              <div key={l} className="rounded-xl bg-white px-2 py-2.5 ring-1 ring-inset ring-navy-100">
                <dt className="sr-only">{l}</dt>
                <dd className="font-display text-lg font-bold text-navy-900">{v}</dd>
                <dd className="text-xs text-navy-500">{l}</dd>
              </div>
            ))}
          </dl>
        </div>
      </motion.section>

      {/* Two ways in: jump straight into the wizard with the category chosen. */}
      <motion.section {...rise(0.08)} aria-labelledby="choose-path">
        <h2 id="choose-path" className="font-display text-lg font-semibold text-navy-900">
          Choose where to begin
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {PATHS.map((p) => (
            <Link
              key={p.category}
              href={href(`/test/start?category=${p.category}`)}
              className="group relative flex flex-col rounded-2xl border border-navy-100 bg-white p-6 shadow-card transition hover:-translate-y-0.5 hover:border-accent-300 hover:shadow-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-100"
            >
              <div className="flex items-start justify-between">
                <span className="grid h-12 w-12 place-items-center rounded-xl bg-navy-900 text-accent-300">
                  <p.icon className="h-6 w-6" />
                </span>
                <span className="grid h-9 w-9 place-items-center rounded-full bg-primary-50 text-navy-700 transition group-hover:bg-accent-400 group-hover:text-navy-900">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-5 font-display text-lg font-semibold text-navy-900">{p.title}</p>
              <p className="mt-1 text-sm text-navy-500">{p.body}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {p.tags.map((t) => (
                  <span key={t} className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-medium text-navy-700 ring-1 ring-inset ring-primary-100">
                    {t}
                  </span>
                ))}
              </div>
            </Link>
          ))}
        </div>
      </motion.section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <motion.div {...rise(0.14)}>
          <Card className="h-full p-6">
            <h2 className="font-display text-[15px] font-semibold text-navy-900">How your first test works</h2>
            <ol className="mt-5 grid gap-5 sm:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <div className="flex items-center gap-3">
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-navy-900 font-display text-sm font-bold text-accent-300">{i + 1}</span>
                    <s.icon className="h-4 w-4 text-navy-400" aria-hidden />
                  </div>
                  <p className="mt-3 font-semibold text-navy-900">{fill(s.title)}</p>
                  <p className="mt-1 text-sm text-navy-500">{fill(s.body)}</p>
                </li>
              ))}
            </ol>
            <div className="mt-6 flex items-center gap-2 rounded-xl bg-primary-50 px-4 py-3 text-sm text-navy-600">
              <Save className="h-4 w-4 shrink-0 text-navy-500" /> Lost connection or refreshed the page? You continue exactly where you left off.
            </div>
          </Card>
        </motion.div>

        <motion.div {...rise(0.2)}>
          <Card className="h-full p-6">
            <h2 className="font-display text-[15px] font-semibold text-navy-900">You’ll unlock</h2>
            <ul className="mt-5 space-y-4">
              {UNLOCKS.map((u) => (
                <li key={u.title} className="flex gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-50 text-navy-700 ring-1 ring-inset ring-primary-100">
                    <u.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-semibold text-navy-900">{u.title}</p>
                    <p className="mt-0.5 text-sm text-navy-500">{u.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            <ButtonLink href={href("/test/start")} className="mt-6 w-full" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Take the test
            </ButtonLink>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
