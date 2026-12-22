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
    { icon: FileText, value: "Detailed solutions", label: "Step by step for every question", color: "text-[#22C1D6]" },
  ];
  return (
    <section aria-label="Highlights" className="relative border-y border-white/5 bg-navy-900">
      {/* Two per row from the smallest phone (icon above the text under 480px), four in a row on desktop. */}
      <ul className="container relative grid grid-cols-2 gap-x-3 divide-white/10 py-2 lg:grid-cols-4 lg:gap-x-0 lg:divide-x lg:py-1">
        {ITEMS.map((i) => (
          <li key={i.value} className="flex min-w-0 flex-col items-start gap-2 px-1 py-3.5 min-[480px]:flex-row min-[480px]:items-center min-[480px]:gap-3.5 min-[480px]:px-2 min-[480px]:py-4 sm:px-6">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/[0.07] ring-1 ring-inset ring-white/10">
              {/* Colour on the icon itself: the dark-card rule in globals.css greys the tile's own colour. */}
              <i.icon className={`h-5 w-5 ${i.color}`} />
            </span>
            <div className="min-w-0">
              <p className="font-display text-[14.5px] font-bold leading-snug text-white min-[480px]:truncate min-[480px]:text-[15px]">{i.value}</p>
              <p className="text-[12px] leading-snug text-navy-300 min-[480px]:truncate min-[480px]:text-[12.5px]">{i.label}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
