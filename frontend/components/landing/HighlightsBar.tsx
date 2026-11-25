"use client";

import { BookOpenCheck, GraduationCap, LineChart, Timer } from "lucide-react";
import { useCatalogFacts } from "./useCatalogFacts";

/** Dark navy strip under the hero: the four facts a school or student checks first. */
export function HighlightsBar() {
  const f = useCatalogFacts();
  const ITEMS = [
    { icon: GraduationCap, value: f.classRange, label: "CBSE · ICSE · State boards" },
    { icon: BookOpenCheck, value: f.examNames.slice(0, 3).join(" · "), label: "Entrance exam papers" },
    { icon: Timer, value: `${f.questions} Qs · ${f.minutes} min`, label: "Server-timed, auto-saved" },
    { icon: LineChart, value: "Instant analysis", label: "Topic-wise, after every test" },
  ];
  return (
    <section aria-label="Highlights" className="relative border-y border-white/5 bg-navy-900">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(40%_120%_at_50%_0%,rgba(201,162,77,0.10),transparent)]" aria-hidden />
      <ul className="container relative grid grid-cols-2 divide-white/10 py-2 lg:grid-cols-4 lg:divide-x">
        {ITEMS.map((i) => (
          <li key={i.value} className="flex items-center gap-3.5 px-2 py-5 sm:px-6">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-accent-400/30 bg-accent-400/10 text-accent-300">
              <i.icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-[15px] font-bold text-white sm:text-base">{i.value}</p>
              <p className="text-xs text-navy-300 sm:text-[13px]">{i.label}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
