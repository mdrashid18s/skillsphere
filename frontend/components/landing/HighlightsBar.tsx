"use client";

import { FileText, GraduationCap, Sparkles, Trophy } from "lucide-react";
import { useCatalogFacts } from "./useCatalogFacts";

/** Dark navy strip under the hero: the four things a student checks first. */
export function HighlightsBar() {
  const f = useCatalogFacts();
  const ITEMS = [
    { icon: GraduationCap, value: f.classRange, label: "CBSE · ICSE · State boards", color: "text-info-300" },
    // "NEET · JEE · BITSAT": one name per exam family, so the line fits.
    { icon: Trophy, value: "Entrance exams", label: Array.from(new Set(f.examNames.map((n) => n.split(" ")[0]))).join(" · "), color: "text-iris-300" },
    { icon: Sparkles, value: "Adaptive tests", label: "Questions adapt to your level", color: "text-success-300" },
    { icon: FileText, value: "Chapter-wise notes", label: "Quick revision for every topic", color: "text-[#22C1D6]" },
  ];
  return (
    <section aria-label="Highlights" className="relative border-y border-white/5 bg-navy-900">
      <ul className="container relative grid grid-cols-1 divide-white/10 py-1 min-[480px]:grid-cols-2 lg:grid-cols-4 lg:divide-x">
        {ITEMS.map((i) => (
          <li key={i.value} className="flex items-center gap-3.5 px-2 py-4 sm:px-6">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.07] ring-1 ring-inset ring-white/10">
              {/* Colour on the icon itself: the dark-card rule in globals.css greys the tile's own colour. */}
              <i.icon className={`h-5 w-5 ${i.color}`} />
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-[15px] font-bold text-white">{i.value}</p>
              <p className="truncate text-[12.5px] text-navy-300">{i.label}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
