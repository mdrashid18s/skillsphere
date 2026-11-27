"use client";

import { ArrowRight, CheckCircle2, Flame, GraduationCap, ShieldCheck, Trophy, Zap } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService, DEMO_PLANS } from "@/services/subscription.service";
import { Button, ButtonLink } from "@/components/common/Button";
import { PlanPicker } from "@/components/subscription/PlanPicker";
import { useLandingLinks } from "@/contexts/SiteContext";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { useAuth } from "@/contexts/AuthContext";
import { SectionHeading } from "./SectionHeading";
import { useCatalogFacts } from "./useCatalogFacts";
import { cn } from "@/utils/cn";
import { DEMO_MODE } from "@/utils/config";

/** Free tests per track first, then one plan per exam / class (prices set by the super admin). */
export function Pricing() {
  const links = useLandingLinks();
  const { status, user } = useAuth();
  const { openAuthModal } = useAuthModal();
  const authed = status === "authenticated" && !!user;
  const { data: subSummary } = useAsync(() => (authed ? subscriptionService.summary() : Promise.resolve(null)), [authed]);
  const { data } = useAsync(() => subscriptionService.publicPlans(), []);
  const free = data?.freeTestLimit ?? 5;
  // Real plans (set by the super admin); sample plans only in demo mode.
  const plans = data?.plans && data.plans.length > 0 ? data.plans : DEMO_MODE ? DEMO_PLANS : [];
  const facts = useCatalogFacts();

  const freeCards = [
    {
      id: "class",
      icon: GraduationCap,
      iconBg: "bg-accent-50 text-accent-800 border-accent-200",
      borderHover: "hover:border-accent-300 hover:shadow-lift",
      title: "School Curriculum",
      tagline: `Class 1 to 12 · All Subjects`,
      description: `Complete syllabus practice for CBSE, ICSE and State boards with instant chapter-wise feedback and explanations.`,
      chips: facts.classChips,
      highlights: [
        `${free} Free mock tests included`,
        "Practice papers (Set 1–10) for every subject",
        "Full syllabus coverage for Class 1 to 12",
        "CBSE, ICSE & State Board aligned questions",
        "Instant step-by-step solutions & hints",
      ],
      btnVariant: "accent" as const,
      btnClass: "",
      btnLabel: "Start Free Trial",
    },
    {
      id: "entrance",
      icon: Trophy,
      iconBg: "bg-accent-100 text-navy-950 border-accent-300",
      borderHover: "hover:border-accent-400 hover:shadow-lift",
      title: "Entrance Exams",
      tagline: `NEET, JEE & BITSAT`,
      description: `Timed full-length mock papers with exam pattern weighting and nationwide performance benchmark.`,
      // One chip per exam (not per plan tier), like the class groups on the other card.
      chips: facts.examNames,
      highlights: [
        `${free} Free mock tests included`,
        "Practice papers (Set 1–10) for every subject",
        "Real exam simulation and official marking schemes",
        "Physics, Chemistry, Maths & Biology coverage",
        "Instant score, accuracy & percentile prediction",
      ],
      btnVariant: "accent" as const,
      btnClass: "",
      btnLabel: "Start Free Trial",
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

        <div className="relative mx-auto mt-12 max-w-5xl">
          {/* Desktop Center 'OR' Floating Disc */}
          <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 hidden -translate-x-1/2 -translate-y-1/2 md:flex flex-col items-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-navy-200 bg-white text-xs font-black tracking-widest text-navy-700 shadow-card ring-8 ring-surface">
              OR
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {freeCards.map((c, i) => (
              <div key={c.id}>
                {i > 0 && (
                  <div className="flex items-center gap-3 my-4 md:hidden">
                    <div className="h-px flex-1 bg-navy-200" />
                    <span className="rounded-full border border-navy-200 bg-white px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-navy-600 shadow-sm">OR</span>
                    <div className="h-px flex-1 bg-navy-200" />
                  </div>
                )}
                <div
                  className={cn(
                    "group relative flex h-full flex-col justify-between overflow-hidden rounded-3xl border border-navy-100 bg-white p-7 text-navy-900 shadow-card transition-all duration-300 sm:p-8",
                    c.borderHover
                  )}
                >
                  <div>
                    {/* Main Title & Icon */}
                    <div className="flex items-start gap-4">
                      <div className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-2xl border shadow-soft", c.iconBg)}>
                        <c.icon className="h-6 w-6" />
                      </div>
                      <div>
                        <h3 className="font-display text-2xl font-bold tracking-tight text-navy-950 sm:text-[26px]">
                          {c.title}
                        </h3>
                        <p className="mt-1 text-xs font-semibold uppercase tracking-wider text-accent-600">
                          {c.tagline}
                        </p>
                      </div>
                    </div>

                    <p className="mt-4 text-sm leading-relaxed text-navy-600">
                      {c.description}
                    </p>

                    {/* Feature Highlights with Checks */}
                    <ul className="my-6 space-y-2.5 border-y border-navy-100 py-5">
                      {c.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2.5 text-xs text-navy-700 sm:text-sm">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-600" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>

                    {/* Tags / Chips */}
                    <div className="flex flex-wrap gap-2">
                      {c.chips.map((x) => (
                        <span
                          key={x}
                          className="rounded-xl border border-navy-100 bg-navy-50/70 px-3 py-1 text-xs font-medium text-navy-700 transition group-hover:border-navy-200 group-hover:bg-navy-100/80"
                        >
                          {x}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* CTA inside Card */}
                  <div className="mt-8 pt-2">
                    {authed ? (
                      <ButtonLink
                        href={`/test/start?category=${c.id}`}
                        variant={c.btnVariant}
                        size="lg"
                        className={cn("w-full justify-center text-sm font-bold shadow-soft", c.btnClass)}
                        rightIcon={<ArrowRight className="h-4 w-4" />}
                      >
                        Start Test
                      </ButtonLink>
                    ) : (
                      <Button
                        onClick={() => openAuthModal({ view: "signup" })}
                        variant={c.btnVariant}
                        size="lg"
                        className={cn("w-full justify-center text-sm font-bold shadow-soft", c.btnClass)}
                        rightIcon={<ArrowRight className="h-4 w-4" />}
                      >
                        {c.btnLabel}
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Trust Indicators Strip */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 rounded-2xl border border-navy-100 bg-white px-6 py-3.5 text-xs font-medium text-navy-600 shadow-card sm:text-sm">
            <span className="inline-flex items-center gap-2">
              <Zap className="h-4 w-4 text-accent-500" />
              Instant activation — no credit card needed
            </span>
            <span className="hidden sm:inline text-navy-200">•</span>
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-accent-500" />
              Real exam environment & analytics
            </span>
            <span className="hidden sm:inline text-navy-200">•</span>
            <span className="inline-flex items-center gap-2">
              <Flame className="h-4 w-4 text-accent-500" />
              First test sets your personalized learning path
            </span>
          </div>
        </div>

        <div className="mt-20">
          <h3 className="text-center font-display text-2xl font-bold text-navy-900">Test packages</h3>
          <p className="mx-auto mt-2 max-w-xl text-center text-navy-500">Each package gives a fixed number of tests plus notes for one exam or class. Pay once, no monthly bills.</p>
          <div className="mt-8">
            {plans.length ? (
              <PlanPicker
                plans={plans}
                active={subSummary?.active ?? []}
                pending={subSummary?.pending ?? []}
                ctaHref={links.signup}
              />
            ) : (
              <p className="text-center text-sm text-navy-400">Loading plans…</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
