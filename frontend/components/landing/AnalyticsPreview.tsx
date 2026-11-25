"use client";

import { LineChart } from "@/components/charts/LineChart";
import { BarList } from "@/components/charts/BarList";
import { STATUS, masteryTone } from "@/components/charts/palette";
import { SectionHeading } from "./SectionHeading";

const TREND = [512, 538, 531, 566, 590, 604, 633, 651, 668, 702].map((v, i) => ({ label: `Test ${i + 1}`, value: v }));
const TOPICS = [
  { label: "Projectile Motion", value: 82 },
  { label: "Newton's Laws", value: 74 },
  { label: "Molar Mass", value: 61 },
  { label: "Differentiation", value: 47 },
];

export function AnalyticsPreview() {
  return (
    <section className="border-y border-navy-100 bg-white py-20 sm:py-24">
      <div className="container">
        <SectionHeading eyebrow="Performance analytics" title="Know exactly where you stand" description="Every test feeds a picture of your progress — by subject, by topic, over time — so the next step is always obvious." />
        <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div data-card className="rounded-3xl border border-navy-100 bg-surface p-6">
            <div className="flex items-baseline justify-between">
              <p className="font-semibold text-navy-900">Skill score over time</p>
              <span className="text-sm font-semibold text-success-700">+190 in 10 tests</span>
            </div>
            <div className="mt-4">
              <LineChart data={TREND} ariaLabel="Example skill score over ten tests" />
            </div>
          </div>
          <div data-card className="rounded-3xl border border-navy-100 bg-surface p-6">
            <p className="font-semibold text-navy-900">Topic mastery</p>
            <BarList
              className="mt-6"
              items={TOPICS.map((t) => {
                const tone = masteryTone(t.value);
                return { ...t, color: STATUS[tone], tag: tone === "good" ? "Strong" : tone === "warning" ? "Building" : "Focus" };
              })}
            />
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-navy-400">Example data for illustration.</p>
      </div>
    </section>
  );
}
