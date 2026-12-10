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
    <section className="relative isolate -mt-16 flex min-h-[78svh] items-center sm:min-h-[88svh] overflow-hidden pb-20 pt-[104px] text-white">
      <a href="#categories" className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1 text-xs font-medium text-white/70 hover:text-white" aria-label="Scroll to the next section">
        Scroll
        <ChevronDown className="h-5 w-5" />
      </a>
      <HeroBackground />
      <div className="container">
        <div className="max-w-2xl">
          <div className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/20 bg-navy-950/40 px-3 py-1 text-[11.5px] font-semibold text-white backdrop-blur-sm sm:gap-2 sm:text-xs">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-royal-600" />
            {/* Phones: a shorter line so the badge stays on one row. */}
            <span className="truncate sm:hidden">
              Tests for {f.classRange}, {f.examNames.slice(0, 2).join(", ")}
            </span>
            <span className="hidden sm:inline">
              Practice tests for {f.classRange}, {f.examNames.slice(0, 3).join(", ")}
            </span>
          </div>
          {/* Devanagari needs room above and below the headline (matras), so Hindi gets taller lines. */}
          <h1 className="mt-4 text-[32px]/[1.18] sm:mt-5 font-extrabold tracking-[-0.02em] text-white sm:text-[44px]/[1.15] lg:text-[52px]/[1.12] [html[lang=hi]_&]:leading-[1.38]">
            Practise smarter.
            <br />
            <span className="text-royal-600 [text-shadow:0_0_18px_rgba(62,85,200,0.28)]">Score higher.</span>
          </h1>
          <p className="mt-3.5 max-w-xl text-[15px] leading-relaxed text-navy-100/90 sm:mt-5 sm:text-lg">
            Chapter-wise tests for your class and full mock papers for your entrance exam, with step-by-step solutions and a clear report after every test.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:flex sm:flex-row sm:gap-3 [&>*:only-child]:col-span-2 max-sm:[&>*]:h-11 max-sm:[&>*]:gap-1.5 max-sm:[&>*]:px-2 max-sm:[&>*]:text-[14px]">
            {authed ? (
              <>
                <ButtonLink href={student ? "/test/start" : "/super-admin"} size="lg" variant="accent" className="bg-royal-600 text-white shadow-[0_8px_22px_-12px_rgba(62,85,200,0.55)] hover:bg-royal-500 hover:text-white" leftIcon={student ? <PlayCircle className="h-4 w-4" /> : <LayoutDashboard className="h-4 w-4" />} rightIcon={<ArrowRight className="hidden h-4 w-4 sm:block" />}>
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
                <Button size="lg" variant="accent" className="bg-royal-600 text-white shadow-[0_8px_22px_-12px_rgba(62,85,200,0.55)] hover:bg-royal-500 hover:text-white" rightIcon={<ArrowRight className="hidden h-4 w-4 sm:block" />} onClick={() => openAuthModal({ view: "signup" })}>
                  Start {f.freeTests} free tests
                </Button>
                <ButtonLink href={links.section("categories")} size="lg" variant="ghost" className="border border-white/25 bg-white/5 text-white hover:bg-white/10 hover:text-white" leftIcon={<Compass className="h-4 w-4" />}>
                  Explore courses
                </ButtonLink>
              </>
            )}
          </div>

          {/* Phones get short labels so the three points sit on two compact lines. */}
          <ul className="mt-6 flex flex-wrap gap-x-4 gap-y-2 text-[13px] text-navy-100/90 sm:mt-9 sm:gap-x-6 sm:gap-y-3 sm:text-sm">
            <li className="flex items-center gap-1.5 sm:gap-2">
              <Gift className="h-4 w-4 shrink-0 text-royal-600" />
              <span className="sm:hidden">
                {f.freeTests} free tests
              </span>
              <span className="hidden sm:inline">
                {f.freeTests} free tests, no card needed
              </span>
            </li>
            <li className="flex items-center gap-1.5 sm:gap-2">
              <BookOpenCheck className="h-4 w-4 shrink-0 text-royal-600" />
              <span className="sm:hidden">Full solutions</span>
              <span className="hidden sm:inline">Solution for every question</span>
            </li>
            <li className="flex items-center gap-1.5 sm:gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-royal-600" />
              <span className="sm:hidden">Level-wise tests</span>
              <span className="hidden sm:inline">Tests that match your level</span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
