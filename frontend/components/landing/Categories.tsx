"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, GraduationCap, Trophy } from "lucide-react";
import Link from "next/link";
import { SectionHeading } from "./SectionHeading";
import { useCatalogFacts } from "./useCatalogFacts";

const CATS = [
  {
    intent: "class",
    icon: GraduationCap,
    title: "Class-wise tests",
    body: "Practise according to your school class and curriculum — CBSE, ICSE and State boards.",
    tint: "from-white to-white",
    iconTint: "bg-navy-900",
  },
  {
    intent: "entrance",
    icon: Trophy,
    title: "Entrance exam tests",
    body: "Prepare for competitive examinations with exam-pattern questions and negative marking.",
    tint: "from-white to-white",
    iconTint: "bg-navy-900",
  },
];

export function Categories() {
  const facts = useCatalogFacts();
  const chipsFor = (intent: string) => (intent === "class" ? facts.classChips : facts.examNames);
  return (
    <section id="categories" className="scroll-mt-20 py-20 sm:py-24">
      <div className="container">
        <SectionHeading eyebrow="Testing categories" title="Two ways to practise, one engine underneath" description={`Pick a path, narrow it down to a subtopic, and get a ${facts.questions}-question paper tuned to where you are right now.`} />
        <div className="mt-12 grid gap-5 md:grid-cols-2">
          {CATS.map((c, i) => (
            <motion.div key={c.title} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: "-80px" }} transition={{ delay: i * 0.1 }}>
              <Link href={`/tests/${c.intent}`} className={`group relative block h-full overflow-hidden rounded-3xl border border-navy-100 bg-gradient-to-b ${c.tint} p-7 shadow-card transition duration-300 hover:-translate-y-1 hover:shadow-lift sm:p-8`}>
                <div className="flex items-start justify-between">
                  <span className={`grid h-12 w-12 place-items-center rounded-2xl ${c.iconTint} text-accent-400 shadow-soft`}>
                    <c.icon className="h-6 w-6" />
                  </span>
                  <ArrowUpRight className="h-5 w-5 text-navy-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-primary-700" />
                </div>
                <h3 className="mt-6 text-xl font-bold text-navy-900">{c.title}</h3>
                <p className="mt-2 max-w-md text-navy-500">{c.body}</p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {chipsFor(c.intent).map((ch) => (
                    <span key={ch} className="rounded-full border border-navy-100 bg-white px-3 py-1 text-xs font-medium text-navy-600">
                      {ch}
                    </span>
                  ))}
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
