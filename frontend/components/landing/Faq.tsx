"use client";

import { useFillFacts } from "@/components/landing/useCatalogFacts";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";
import { cn } from "@/utils/cn";
import { faqJsonLd } from "@/utils/seo";
import { JsonLd } from "@/components/common/JsonLd";
import { SectionHeading } from "./SectionHeading";

const FAQS = [
  { q: "Who is SkillSphere for?", a: "Students in {classes} practising their school curriculum, and aspirants preparing for entrance exams such as {exams}." },
  { q: "How many tests are free?", a: "Every student gets {free} free tests, for any class or entrance exam, with full solutions and a report. No card is needed." },
  { q: "How long is each test?", a: "Every test has {q} multiple-choice questions and a {m}-minute time limit. A correct answer earns +4 and a wrong one −1, like most entrance exams." },
  { q: "What if my internet drops or I refresh the page?", a: "Your answers save by themselves. After a refresh, the test opens again at the same question, and the timer carries on." },
  { q: "Do the tests change with my level?", a: "Yes. As more students take a test, the mix of easy, medium and hard questions slowly adjusts, so the test stays right for your level." },
  { q: "Can I see the correct answers?", a: "Yes, after you submit. Every question shows the right answer with a step-by-step solution. Answers are never shown during a test." },
  { q: "How do I pay for a package?", a: "Add a package to your cart and pay online by UPI, card, net banking or wallet. Your tests unlock as soon as the payment goes through, and your receipt is saved in My profile." },
];

export function Faq() {
  const fill = useFillFacts();
  const [open, setOpen] = useState<number | null>(0);
  const schema = faqJsonLd(FAQS.map((f) => ({ q: f.q, a: fill(f.a) })));
  return (
    <section className="bg-white py-16 sm:py-20">
      <JsonLd data={schema} />
      <div className="container max-w-3xl">
        <SectionHeading eyebrow="FAQ" title="Questions students ask" />
        <dl className="mt-10 divide-y divide-navy-100 rounded-2xl border border-navy-100 bg-white shadow-card">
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
