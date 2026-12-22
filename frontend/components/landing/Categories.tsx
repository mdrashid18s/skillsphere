"use client";

import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, GraduationCap, Trophy } from "lucide-react";
import Link from "next/link";
import { cn } from "@/utils/cn";
import { catalogListPath } from "@/utils/catalogPaths";
import { SectionHeading } from "./SectionHeading";
import { useCatalogFacts } from "./useCatalogFacts";

/** Explore courses: the two tracks a student can practise for, each with what it covers. */
export function Categories() {
  const f = useCatalogFacts();
  const CATS = [
    {
      intent: "class" as const,
      tone: "tone-info",
      icon: GraduationCap,
      title: "School classes",
      tag: `${f.classRange} · CBSE, ICSE & State boards`,
      body: "Chapter-wise and topic-wise tests that follow your school syllabus, so you are ready for every unit test and exam.",
      points: ["Topic tests for every subject and chapter", "Practice tests from the topics you pick", "Step-by-step solutions for every question"],
      chips: f.classChips,
      cta: "See class tests",
    },
    {
      intent: "entrance" as const,
      tone: "tone-violet",
      icon: Trophy,
      title: "Entrance exams",
      tag: f.examNames.join(" · "),
      body: "Full mock papers in the real exam pattern and marking, with a rank among other students and a topic-wise report.",
      points: ["Timed, full-screen mock tests", "Physics, Chemistry, Maths & Biology", "Score, accuracy and rank after every test"],
      chips: f.examNames,
      cta: "See exam tests",
    },
  ];

  return (
    <section id="categories" className="scroll-mt-20 bg-white py-16 sm:py-20">
      <div className="container">
        <SectionHeading eyebrow="Explore courses" title="What are you preparing for?" description={`First ${f.freeTests} tests free.`} />
        {/* Classes / Entrance sites: only this site's card (data-only, globals.css). On the main site
            each card opens its tests on its own site, still signed in (middleware.ts → /handoff/open). */}
        <div className="section-pair mt-10 grid gap-5 md:grid-cols-2">
          {CATS.map((c, i) => (
            <motion.div key={c.intent} data-only={c.intent} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-60px" }} transition={{ delay: i * 0.08 }}>
              <Link
                href={catalogListPath(c.intent)}
                title={`${c.title} — ${c.tag} on SkillSphere`}
                aria-label={`Explore ${c.title}: ${c.tag}`}
                className={cn("group tint flex h-full flex-col rounded-3xl border p-6 shadow-card transition duration-300 hover:-translate-y-0.5 hover:shadow-lift sm:p-7", c.tone)}
              >
                <div className="flex items-start gap-4">
                  <span className="icon-chip grid h-12 w-12 shrink-0 place-items-center rounded-2xl">
                    <c.icon className="h-6 w-6" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-[21px] font-bold tracking-[-0.01em] text-navy-900">{c.title}</h3>
                    <p className="mt-0.5 text-[13px] font-semibold" style={{ color: "var(--tone-fg)" }}>
                      {c.tag}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-[14.5px] leading-relaxed text-navy-600">{c.body}</p>
                <ul className="mt-4 space-y-2">
                  {c.points.map((p) => (
                    <li key={p} className="flex items-center gap-2.5 text-[14px] text-navy-700">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-success-600" /> {p}
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex flex-wrap gap-2">
                  {c.chips.map((ch) => (
                    <span key={ch} className="rounded-full bg-white px-3 py-1 text-xs font-medium text-navy-700 ring-1 ring-inset ring-navy-200/80">
                      {ch}
                    </span>
                  ))}
                </div>
                <span className="mt-auto inline-flex items-center gap-1.5 pt-6 text-[14px] font-semibold" style={{ color: "var(--tone-fg)" }}>
                  {c.cta} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
