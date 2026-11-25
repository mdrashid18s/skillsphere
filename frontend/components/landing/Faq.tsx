"use client";

import { useFillFacts } from "@/components/landing/useCatalogFacts";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { cn } from "@/utils/cn";
import { SectionHeading } from "./SectionHeading";

const FAQS = [
  { q: "Who is SkillSphere for?", a: "Students in {classes} practising their school curriculum, and aspirants preparing for entrance exams such as {exams}." },
  { q: "How long is each test?", a: "Every test has 50 multiple-choice questions and a 60-minute time limit. Correct answers earn +4 and incorrect answers −1, mirroring common entrance-exam marking." },
  { q: "What happens if my internet drops or I refresh the page?", a: "Your answers save automatically. If you lose connection we keep retrying in the background, and after a refresh the test resumes exactly where you left off. The timer keeps running on the server." },
  { q: "How does the adaptive difficulty work?", a: "We track performance separately for every class/exam, subject, topic and subtopic. Once there’s enough data, the mix of easy, medium and hard questions shifts gradually — harder when students consistently do well, easier and more conceptual when they struggle." },
  { q: "Is the skill score an official grade?", a: "No. The skill score is a practice indicator that combines accuracy, question difficulty, consistency and speed. It helps you track progress and is not an academic grade or rank." },
  { q: "Can I see the correct answers?", a: "Yes — after you submit. Each question has a worked explanation in the detailed analysis view. Answers are never revealed during a test." },
];

export function Faq() {
  const fill = useFillFacts();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section className="border-t border-navy-100 bg-white py-20 sm:py-24">
      <div className="container max-w-3xl">
        <SectionHeading eyebrow="FAQ" title="Questions, answered" />
        <dl className="mt-12 divide-y divide-navy-100 rounded-2xl border border-navy-100">
          {FAQS.map((f, i) => (
            <div key={f.q}>
              <dt>
                <button className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left sm:px-6" aria-expanded={open === i} aria-controls={`faq-${i}`} onClick={() => setOpen(open === i ? null : i)}>
                  <span className="font-semibold text-navy-900">{f.q}</span>
                  <Plus className={cn("h-5 w-5 shrink-0 text-navy-400 transition-transform duration-300", open === i && "rotate-45 text-primary-700")} />
                </button>
              </dt>
              <AnimatePresence initial={false}>
                {open === i && (
                  <motion.dd id={`faq-${i}`} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <p className="px-5 pb-5 text-navy-500 sm:px-6">{fill(f.a)}</p>
                  </motion.dd>
                )}
              </AnimatePresence>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
