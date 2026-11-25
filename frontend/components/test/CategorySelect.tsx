"use client";

import { useFillFacts } from "@/components/landing/useCatalogFacts";
import { motion } from "framer-motion";
import { ArrowRight, GraduationCap, Trophy } from "lucide-react";
import type { TestCategory } from "@/types/catalog";

const CARDS = [
  {
    key: "class" as const,
    title: "Class-Wise Test",
    body: "Practise according to your school class and curriculum.",
    meta: "Class 1–12 · CBSE, ICSE, State",
    icon: GraduationCap,
    accent: "from-primary-600 to-violet-600",
    glow: "bg-primary-200",
  },
  {
    key: "entrance" as const,
    title: "Entrance Exam Test",
    body: "Prepare for competitive examinations.",
    meta: "{examsDot}",
    icon: Trophy,
    accent: "from-accent-500 to-primary-600",
    glow: "bg-accent-200",
  },
];

function Illustration({ kind }: { kind: TestCategory }) {
  return kind === "class" ? (
    <svg viewBox="0 0 160 100" className="h-24 w-40" aria-hidden>
      <rect x="18" y="22" width="56" height="70" rx="8" fill="#FBF7EE" stroke="#C9A24D" />
      <rect x="86" y="10" width="56" height="82" rx="8" fill="#fff" stroke="#C9A24D" />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x="96" y={24 + i * 14} width={i % 2 ? 26 : 36} height="6" rx="3" fill="#C9A24D" opacity={0.5 + i * 0.12} />
      ))}
      <circle cx="46" cy="50" r="14" fill="#3a4458" opacity="0.2" />
      <path d="M38 50l6 6 11-12" fill="none" stroke="#18202F" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 160 100" className="h-24 w-40" aria-hidden>
      <path d="M80 12l10 20 22 3-16 15 4 22-20-11-20 11 4-22-16-15 22-3z" fill="#F6EEDC" stroke="#C9A24D" strokeWidth="2" strokeLinejoin="round" />
      <rect x="20" y="70" width="28" height="22" rx="5" fill="#FBF7EE" stroke="#C9A24D" />
      <rect x="66" y="60" width="28" height="32" rx="5" fill="#F6EEDC" stroke="#C9A24D" />
      <rect x="112" y="48" width="28" height="44" rx="5" fill="#C9A24D" stroke="#5b6679" />
    </svg>
  );
}

export function CategorySelect({ onSelect }: { onSelect: (c: TestCategory) => void }) {
  const fill = useFillFacts();
  return (
    <div className="grid gap-5 md:grid-cols-2">
      {CARDS.map((c, i) => (
        <motion.button
          key={c.key}
          onClick={() => onSelect(c.key)}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.08 }}
          whileHover={{ y: -4 }}
          whileTap={{ scale: 0.99 }}
          className="group relative overflow-hidden rounded-3xl border border-navy-100 bg-white p-7 text-left shadow-card transition-shadow hover:shadow-lift focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-200 sm:p-8"
        >
          <div className={`absolute -right-16 -top-16 h-48 w-48 rounded-full ${c.glow} opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-60`} aria-hidden />
          <div className="relative flex items-start justify-between gap-4">
            <span className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br ${c.accent} text-white shadow-soft`}>
              <c.icon className="h-6 w-6" />
            </span>
            <Illustration kind={c.key} />
          </div>
          <h2 className="relative mt-4 text-xl font-bold text-navy-900">{c.title}</h2>
          <p className="relative mt-1.5 text-navy-500">{c.body}</p>
          <p className="relative mt-4 text-xs font-medium text-navy-400">{fill(c.meta)}</p>
          <span className="relative mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-700">
            Choose <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
          </span>
        </motion.button>
      ))}
    </div>
  );
}
