"use client";

import { ArrowRight, Gift, PlayCircle } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { subscriptionService, DEMO_PLANS } from "@/services/subscription.service";
import { Button, ButtonLink } from "@/components/common/Button";
import { PlanPicker } from "@/components/subscription/PlanPicker";
import { useLandingLinks } from "@/contexts/SiteContext";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { useAuth } from "@/contexts/AuthContext";
import { SectionHeading } from "./SectionHeading";
import { DEMO_MODE } from "@/utils/config";

/** Free tests first (one short banner), then one package per exam / class (prices set by the super admin). */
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

  return (
    <section id="pricing" className="scroll-mt-20 border-y border-navy-100 bg-surface py-16 sm:py-20">
      <div className="container">
        <SectionHeading eyebrow="Pricing" title="Start free. Pay only for your exam." description="Pay once for the class or exam you need. No monthly bills, no hidden charges." />

        {/* Free tests */}
        <div className="tone-success tint mx-auto mt-10 flex max-w-4xl flex-col gap-4 rounded-2xl border bg-white p-5 shadow-card sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="flex items-start gap-4">
            <span className="icon-chip grid h-12 w-12 shrink-0 place-items-center rounded-2xl">
              <Gift className="h-6 w-6" />
            </span>
            <div>
              <p className="font-display text-[18px] font-bold text-navy-900">{free} free tests for every student</p>
              <p className="mt-0.5 text-[14px] leading-relaxed text-navy-600">Try any class or entrance exam test with full solutions and a report. No card needed.</p>
            </div>
          </div>
          {authed ? (
            <ButtonLink href="/test/start" variant="success" className="shrink-0" leftIcon={<PlayCircle className="h-4 w-4" />}>
              Start a test
            </ButtonLink>
          ) : (
            <Button onClick={() => openAuthModal({ view: "signup" })} variant="success" className="shrink-0" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Start free
            </Button>
          )}
        </div>

        {/* Packages */}
        <div className="mt-12">
          <h3 className="text-center font-display text-[22px] font-bold text-navy-900">Test packages</h3>
          <p className="mx-auto mt-1.5 max-w-xl text-center text-[15px] text-navy-500">Each package gives a set number of tests plus notes for one exam or class.</p>
          <div className="mt-7">
            {plans.length ? (
              <PlanPicker plans={plans} active={subSummary?.active ?? []} pending={subSummary?.pending ?? []} ctaHref={links.signup} />
            ) : (
              <p className="text-center text-sm text-navy-400">Loading plans…</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
