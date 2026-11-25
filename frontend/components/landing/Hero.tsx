"use client";

import { ArrowRight, ChevronDown, Compass, ShieldCheck, Timer, Zap } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { HeroBackground } from "./HeroBackground";
import { useLandingLinks } from "@/contexts/SiteContext";
import { useCatalogFacts } from "./useCatalogFacts";

/** Dark hero over the study video. Static (no entrance or floating animations). */
export function Hero() {
  const links = useLandingLinks();
  const f = useCatalogFacts();
  return (
    // -mt-16 pulls the hero up behind the transparent navbar so the dark video starts at the top.
    // Full screen: the hero fills the whole viewport (svh = correct height on mobile browsers too).
    <section className="relative isolate -mt-16 flex min-h-[100svh] items-center overflow-hidden pb-24 pt-[104px] text-white">
      <a href="#exam-preview" className="absolute bottom-6 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1 text-xs font-medium text-white/70 hover:text-white" aria-label="Scroll to the next section">
        Scroll
        <ChevronDown className="h-5 w-5" />
      </a>
      <HeroBackground />
      <div className="container">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-navy-950/40 px-3 py-1 text-xs font-semibold text-white">
            <Zap className="h-3.5 w-3.5 text-accent-400" /> Adaptive tests for {f.classRange}, {f.examNames.slice(0, 3).join(", ")}
          </div>
          <h1 className="mt-5 text-[38px] font-extrabold leading-[1.08] text-white sm:text-5xl lg:text-[54px]">
            Test Your Knowledge.
            <br />
            <span className="text-accent-400">Discover Your Potential.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-navy-200">An intelligent testing platform that adapts to your learning level and helps you improve every day.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            {/* On the dark video: gold button with navy text. */}
            <ButtonLink href={links.signup} size="lg" variant="accent" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Start Your First Test
            </ButtonLink>
            <ButtonLink href={links.section("categories")} size="lg" variant="ghost" className="border border-white/25 bg-white/5 text-white hover:bg-white/10 hover:text-white" leftIcon={<Compass className="h-4 w-4" />}>
              Explore Tests
            </ButtonLink>
          </div>
          <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm text-navy-200">
            <li className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-accent-400" /> {f.questions} questions · {f.minutes} minutes
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-accent-400" /> Server-timed, auto-saved
            </li>
            <li className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-accent-400" /> Difficulty that adapts
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
