"use client";

import { useFillFacts } from "@/components/landing/useCatalogFacts";
import { motion } from "framer-motion";
import { BarChart3, ListChecks, PencilLine, UserPlus } from "lucide-react";
import { SectionHeading } from "./SectionHeading";

const STEPS = [
  { icon: UserPlus, title: "Create your account", body: "Sign up with your email and verify it with a one-time code." },
  { icon: ListChecks, title: "Choose your test", body: "Class or entrance exam, then subject, topic and subtopic." },
  { icon: PencilLine, title: "Take it, distraction-free", body: "{q} MCQs, {m} minutes. Answers save as you go — even if you refresh." },
  { icon: BarChart3, title: "See what to do next", body: "Topic-wise results, explanations and a skill score that tracks growth." },
];

export function HowItWorks() {
  const fill = useFillFacts();
  return (
    <section id="how-it-works" className="scroll-mt-20 border-y border-navy-100 bg-white py-20 sm:py-24">
      <div className="container">
        <SectionHeading eyebrow="How it works" title="From sign-up to insight in four steps" />
        <ol className="relative mt-14 grid gap-10 md:grid-cols-4 md:gap-6">
          <div className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-transparent via-navy-200 to-transparent md:block" aria-hidden />
          {STEPS.map((s, i) => (
            <motion.li key={s.title} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.1 }} className="relative flex gap-4 md:block">
              <div className="relative z-10 grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-navy-900 text-accent-300 shadow-[0_10px_22px_-10px_rgba(24,32,47,0.6)]">
                <s.icon className="h-5 w-5" />
                <span className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-accent-400 text-[10px] font-bold text-navy-900 ring-2 ring-white">{i + 1}</span>
              </div>
              <div className="md:mt-5">
                <h3 className="font-semibold text-navy-900">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-navy-500">{fill(s.body)}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
