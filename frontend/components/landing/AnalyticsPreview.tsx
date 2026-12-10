"use client";

import { LineChart } from "@/components/charts/LineChart";
import { BarList } from "@/components/charts/BarList";
import { STATUS, masteryTone } from "@/components/charts/palette";
import { SectionHeading } from "./SectionHeading";

const TREND = [51, 54, 53, 57, 59, 60, 63, 65, 67, 70].map((v, i) => ({ label: `Test ${i + 1}`, value: v }));
const TOPICS = [
  { label: "Projectile Motion", value: 82 },
  { label: "Newton's Laws", value: 74 },
  { label: "Molar Mass", value: 61 },
  { label: "Differentiation", value: 47 },
];

export function AnalyticsPreview() {
  return (
    <section className="border-y border-navy-100 bg-surface py-16 sm:py-20">
      <div className="container">
        <SectionHeading eyebrow="Your report" title="See your progress after every test" description="Your score over time and your strong and weak topics, so you always know what to study next." />
        <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div data-card className="min-w-0 rounded-3xl border border-navy-100 bg-white p-4 shadow-card sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="font-semibold text-navy-900">Your percentage, test by test</p>
              <span className="text-sm font-semibold text-success-700">+19 points in 10 tests</span>
            </div>
            <div className="mt-4">
              <LineChart data={TREND} yMin={0} yMax={100} format={(v) => `${Math.round(v)}%`} ariaLabel="Example overall percentage over ten tests" />
            </div>
          </div>
          <div data-card className="min-w-0 rounded-3xl border border-navy-100 bg-white p-4 shadow-card sm:p-6">
            <p className="font-semibold text-navy-900">Strong and weak topics</p>
            <BarList
              className="mt-6"
              items={TOPICS.map((t) => {
                const tone = masteryTone(t.value);
                return { ...t, color: STATUS[tone], tag: tone === "good" ? "Strong" : tone === "warning" ? "Improving" : "Needs work" };
              })}
            />
          </div>
        </div>
        <p className="mt-4 text-center text-xs text-navy-400">Example data for illustration.</p>
      </div>
    </section>
  );
}
