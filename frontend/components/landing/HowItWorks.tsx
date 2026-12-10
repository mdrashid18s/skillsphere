"use client";

import { useFillFacts } from "@/components/landing/useCatalogFacts";
import { motion } from "framer-motion";
import { BarChart3, ListChecks, PencilLine, UserPlus } from "lucide-react";
import { cn } from "@/utils/cn";
import { SectionHeading } from "./SectionHeading";

const STEPS = [
  { icon: UserPlus, tone: "tone-info", title: "Sign up free", body: "Create your account with your email. Your first {free} tests are free." },
  { icon: ListChecks, tone: "tone-violet", title: "Pick a test", body: "Choose your class or exam, then the subject and chapter you want to practise." },
  { icon: PencilLine, tone: "tone-warning", title: "Take the test", body: "{q} questions in {m} minutes, just like the real exam. Your answers save as you go." },
  { icon: BarChart3, tone: "tone-success", title: "See your report", body: "Your score, the right answer with its solution, and the topics to work on next." },
];

export function HowItWorks() {
  const fill = useFillFacts();
  return (
    <section id="how-it-works" className="scroll-mt-20 border-y border-navy-100 bg-surface py-16 sm:py-20">
      <div className="container">
        <SectionHeading eyebrow="How it works" title="Start practising in four easy steps" />
        {/* Two compact steps per row on phones, four in a row on desktop. */}
        <ol className="mt-8 grid grid-cols-2 gap-3 sm:mt-10 sm:gap-4 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <motion.li
              key={s.title}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              className={cn("tint relative min-w-0 rounded-2xl border bg-white p-3.5 shadow-card sm:p-5", s.tone)}
            >
              <div className="flex items-center justify-between">
                <span className="icon-chip grid h-9 w-9 place-items-center rounded-xl sm:h-11 sm:w-11">
                  <s.icon className="h-5 w-5" />
                </span>
                <span className="font-display text-[22px] font-bold leading-none tabular-nums opacity-25 sm:text-[28px]" style={{ color: "var(--tone-fg)" }} aria-hidden>
                  0{i + 1}
                </span>
              </div>
              <h3 className="mt-3 font-display text-[14.5px] font-semibold leading-snug text-navy-900 sm:mt-4 sm:text-[16px]">
                <span className="sr-only">Step {i + 1}: </span>
                {s.title}
              </h3>
              <p className="mt-1 text-[12.5px] leading-relaxed text-navy-500 sm:mt-1.5 sm:text-[13.5px]">{fill(s.body)}</p>
            </motion.li>
          ))}
        </ol>
      </div>
    </section>
  );
}
