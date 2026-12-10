"use client";

import { useFillFacts } from "@/components/landing/useCatalogFacts";
import { Bookmark, Clock, Save, ShieldCheck } from "lucide-react";
import { cn } from "@/utils/cn";
import { HeroVisual } from "./HeroVisual";
import { SectionHeading } from "./SectionHeading";

const POINTS = [
  { icon: Clock, tone: "tone-info", title: "Timer on screen", body: "{m} minutes, always in view, just like the real exam." },
  { icon: Save, tone: "tone-success", title: "Answers save by themselves", body: "Refresh or lose Wi-Fi and carry on from the same question." },
  { icon: Bookmark, tone: "tone-violet", title: "Mark for review", body: "Flag a tricky question and come back to it from the palette." },
  { icon: ShieldCheck, tone: "tone-warning", title: "No distractions", body: "One question at a time. Answers show only after you submit." },
];

/** "This is how a test looks": the exam-screen mockup with what helps the student on it. */
export function ExamPreview() {
  const fill = useFillFacts();
  return (
    <section id="exam-preview" className="scroll-mt-16 bg-white py-16 sm:py-20">
      <div className="container grid items-center gap-8 sm:gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-12">
        <div>
          <SectionHeading align="left" eyebrow="The test screen" title="Feels like the real exam" description="Practise in the same format you will face on exam day, so nothing surprises you on the big day." />
          {/* Two per row at every width; on phones the icon sits above the text. */}
          <ul className="mt-8 grid grid-cols-2 gap-3">
            {POINTS.map((p) => (
              <li key={p.title} className={cn("tint flex min-w-0 flex-col gap-2.5 rounded-2xl border p-3.5 sm:flex-row sm:gap-3 sm:p-4", p.tone)}>
                <span className="icon-chip grid h-9 w-9 shrink-0 place-items-center rounded-xl">
                  <p.icon className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold leading-snug text-navy-900 sm:text-[14.5px]">{p.title}</p>
                  <p className="mt-0.5 text-[12.5px] leading-relaxed text-navy-500 sm:text-[13px]">{fill(p.body)}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        {/* Extra padding so the small cards around the mockup have room on all sides. */}
        <div className="px-4 py-8 sm:px-12">
          <HeroVisual />
        </div>
      </div>
    </section>
  );
}
