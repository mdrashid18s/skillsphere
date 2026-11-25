"use client";

import { ArrowRight, GraduationCap, Sparkles, Trophy } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService } from "@/services/subscription.service";
import { ButtonLink } from "@/components/common/Button";
import { PlanPicker } from "@/components/subscription/PlanPicker";
import { useLandingLinks } from "@/contexts/SiteContext";
import { SectionHeading } from "./SectionHeading";
import { useCatalogFacts } from "./useCatalogFacts";

/** Free tests per track first, then one plan per exam / class (prices set by the super admin). */
export function Pricing() {
  const links = useLandingLinks();
  const { data } = useAsync(() => subscriptionService.publicPlans(), []);
  const free = data?.freeTestLimit ?? 5;
  const plans = data?.plans ?? [];
  const exams = plans.filter((p) => p.category === "entrance");
  const facts = useCatalogFacts();

  const freeCards = [
    {
      icon: GraduationCap,
      title: `${free} free class tests`,
      label: "Option 1",
      body: `Any class (${facts.classRange}): CBSE, ICSE or State board, any subject.`,
      chips: facts.classChips,
    },
    {
      icon: Trophy,
      title: `${free} free entrance tests`,
      label: "Option 2",
      body: "Full-pattern practice for the exam you are preparing for.",
      chips: exams.length ? exams.map((e) => e.name) : ["NEET", "JEE Main", "JEE Advanced", "CUET", "BITSAT"],
    },
  ];

  return (
    <section id="pricing" className="scroll-mt-20 bg-surface py-20 sm:py-24">
      <div className="container">
        <SectionHeading
          eyebrow="Pricing"
          title="Start free. Pay only for your exam."
          description={`Every student gets ${free} free tests — for classes or for an entrance exam. Your first test decides which. After that, buy a test package with notes for just the exam or class you need.`}
        />

        <div className="relative mx-auto mt-12 grid max-w-5xl gap-5 md:grid-cols-2">
          <span className="absolute left-1/2 top-1/2 z-10 hidden h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-4 border-surface bg-accent-400 text-sm font-bold text-navy-900 md:grid">OR</span>
          {freeCards.map((c) => (
            <div key={c.title} data-card className="relative overflow-hidden rounded-3xl border border-navy-900 bg-navy-900 p-7 text-white shadow-lift">
              <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-accent-400/10" aria-hidden />
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-400 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-navy-900">
                <Sparkles className="h-3 w-3" /> {c.label} · Free
              </span>
              <div className="mt-4 flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-accent-300">
                  <c.icon className="h-5 w-5" />
                </span>
                <p className="font-display text-2xl font-bold">{c.title}</p>
              </div>
              <p className="mt-3 text-sm text-navy-200">{c.body}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                {c.chips.map((x) => (
                  <span key={x} className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium text-white">
                    {x}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="mt-6 flex justify-center">
          <ButtonLink href={links.signup} variant="accent" size="lg" rightIcon={<ArrowRight className="h-4 w-4" />}>
            Create free account
          </ButtonLink>
        </div>

        <div className="mt-20">
          <h3 className="text-center font-display text-2xl font-bold text-navy-900">Test packages</h3>
          <p className="mx-auto mt-2 max-w-xl text-center text-navy-500">Each package gives a fixed number of tests plus notes for one exam or class. Pay once, no monthly bills.</p>
          <div className="mt-8">{plans.length ? <PlanPicker plans={plans} ctaHref={links.signup} /> : <p className="text-center text-sm text-navy-400">Loading plans…</p>}</div>
        </div>
      </div>
    </section>
  );
}
