"use client";

import { ArrowRight, BookOpenCheck, ChevronDown, Compass, Gift, LayoutDashboard, PlayCircle, Sparkles } from "lucide-react";
import { Button, ButtonLink } from "@/components/common/Button";
import { HeroBackground } from "./HeroBackground";
import { useLandingLinks } from "@/contexts/SiteContext";
import { useCatalogFacts } from "./useCatalogFacts";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { useAuth } from "@/contexts/AuthContext";

/** Dark hero over the study video. Signed-in students get "Start a test" and their dashboard instead of sign-up. */
export function Hero() {
  const links = useLandingLinks();
  const f = useCatalogFacts();
  const { openAuthModal } = useAuthModal();
  const { status, user } = useAuth();
  const authed = status === "authenticated" && !!user;
  const student = authed && user?.role === "student";

  return (
    // -mt-16 pulls the hero up behind the transparent navbar so the dark video starts at the top.
    <section className="relative isolate -mt-16 flex min-h-[88svh] items-center overflow-hidden pb-20 pt-[104px] text-white">
      <a href="#categories" className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1 text-xs font-medium text-white/70 hover:text-white" aria-label="Scroll to the next section">
        Scroll
        <ChevronDown className="h-5 w-5" />
      </a>
      <HeroBackground />
      <div className="container">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-navy-950/40 px-3 py-1 text-xs font-semibold text-white backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 text-royal-600" /> Practice tests for {f.classRange}, {f.examNames.slice(0, 3).join(", ")}
          </div>
          {/* Devanagari needs room above and below the headline (matras), so Hindi gets taller lines. */}
          <h1 className="mt-5 text-[34px]/[1.2] font-extrabold tracking-[-0.02em] text-white sm:text-[44px]/[1.15] lg:text-[52px]/[1.12] [html[lang=hi]_&]:leading-[1.38]">
            Practise smarter.
            <br />
            <span className="text-royal-600 [text-shadow:0_0_18px_rgba(62,85,200,0.28)]">Score higher.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-navy-100/90">
            Chapter-wise tests for your class and full mock papers for your entrance exam, with step-by-step solutions and a clear report after every test.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {authed ? (
              <>
                <ButtonLink href={student ? "/test/start" : "/super-admin"} size="lg" variant="accent" className="bg-royal-600 text-white shadow-[0_8px_22px_-12px_rgba(62,85,200,0.55)] hover:bg-royal-500 hover:text-white" leftIcon={student ? <PlayCircle className="h-4 w-4" /> : <LayoutDashboard className="h-4 w-4" />} rightIcon={<ArrowRight className="h-4 w-4" />}>
                  {student ? "Start a test" : "Open admin panel"}
                </ButtonLink>
                {student && (
                  <ButtonLink href={links.dashboard} size="lg" variant="ghost" className="border border-white/25 bg-white/5 text-white hover:bg-white/10 hover:text-white" leftIcon={<LayoutDashboard className="h-4 w-4" />}>
                    My dashboard
                  </ButtonLink>
                )}
              </>
            ) : (
              <>
                <Button size="lg" variant="accent" className="bg-royal-600 text-white shadow-[0_8px_22px_-12px_rgba(62,85,200,0.55)] hover:bg-royal-500 hover:text-white" rightIcon={<ArrowRight className="h-4 w-4" />} onClick={() => openAuthModal({ view: "signup" })}>
                  Start {f.freeTests} free tests
                </Button>
                <ButtonLink href={links.section("categories")} size="lg" variant="ghost" className="border border-white/25 bg-white/5 text-white hover:bg-white/10 hover:text-white" leftIcon={<Compass className="h-4 w-4" />}>
                  Explore courses
                </ButtonLink>
              </>
            )}
          </div>

          <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-sm text-navy-100/90">
            <li className="flex items-center gap-2">
              <Gift className="h-4 w-4 text-royal-600" /> {f.freeTests} free tests, no card needed
            </li>
            <li className="flex items-center gap-2">
              <BookOpenCheck className="h-4 w-4 text-royal-600" /> Solution for every question
            </li>
            <li className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-royal-600" /> Tests that match your level
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
