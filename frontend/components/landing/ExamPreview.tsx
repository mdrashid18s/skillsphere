"use client";

import { useFillFacts } from "@/components/landing/useCatalogFacts";
import { Bookmark, Clock, Save, ShieldCheck } from "lucide-react";
import { HeroVisual } from "./HeroVisual";
import { SectionHeading } from "./SectionHeading";

const POINTS = [
  { icon: Clock, title: "Clear timer", body: "{m} minutes, kept by the server — it never drifts or resets." },
  { icon: Save, title: "Every answer auto-saved", body: "Refresh or lose Wi-Fi and pick up exactly where you left off." },
  { icon: Bookmark, title: "Mark for review", body: "Flag tricky questions and jump back from the question palette." },
  { icon: ShieldCheck, title: "Fair and focused", body: "No distractions, and answers are revealed only after you submit." },
];

/** "This is how a test looks" — the exam-screen mockup, moved here from the hero. */
export function ExamPreview() {
  const fill = useFillFacts();
  return (
    <section id="exam-preview" className="scroll-mt-16 border-b border-navy-100 bg-white py-20 sm:py-24">
      <div className="container grid items-center gap-16 lg:grid-cols-[1fr_1.05fr] lg:gap-12">
        <div>
          <SectionHeading align="left" eyebrow="The exam screen" title="A calm, real-exam experience" description="Practise in the same format you’ll face on test day — one question at a time, with everything you need and nothing you don’t." />
          <ul className="mt-8 grid gap-5 sm:grid-cols-2">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-3">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-navy-900 text-accent-300">
                  <p.icon className="h-4.5 w-4.5" />
                </span>
                <div>
                  <p className="font-semibold text-navy-900">{p.title}</p>
                  <p className="mt-0.5 text-sm text-navy-500">{fill(p.body)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        {/* Extra padding so the small cards around the mockup have room on all sides. */}
        <div className="px-4 py-10 sm:px-12">
          <HeroVisual />
        </div>
      </div>
    </section>
  );
}
