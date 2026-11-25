"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft, BarChart3, Check, GraduationCap, Lock, ShieldCheck, Sparkles, Trophy } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { DemoNotice } from "@/components/common/DemoNotice";
import { HeroBackground } from "@/components/landing/HeroBackground";
import { useCatalogFacts } from "@/components/landing/useCatalogFacts";

const FEATURES = [
  { icon: Sparkles, t: "Adaptive question sets", d: "Difficulty tuned to how you actually perform." },
  { icon: BarChart3, t: "Insight after every test", d: "Topic-wise strengths and areas to improve." },
  { icon: ShieldCheck, t: "Fair, server-timed tests", d: "Auto-save and resume — progress is never lost." },
];

/**
 * Auth pages (sign in, sign up, verify email): the hero video fills the screen.
 * Large screens: brand pitch on the left, the form card on the right. Smaller screens: just the card.
 */
/** 1 Account → 2 Verify email → 3 Your goal, shown on the sign-up pages. */
function SignupSteps({ current }: { current: 1 | 2 | 3 }) {
  const steps = ["Account", "Verify email", "Your goal"];
  return (
    <ol className="mb-5 flex items-center gap-2" aria-label="Sign-up steps">
      {steps.map((s, i) => {
        const n = i + 1;
        const done = n < current;
        const on = n === current;
        return (
          <li key={s} className="flex flex-1 items-center gap-2" aria-current={on ? "step" : undefined}>
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${done ? "bg-success-600 text-white" : on ? "bg-navy-900 text-white" : "bg-navy-100 text-navy-500"}`}
            >
              {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : n}
            </span>
            <span className={`truncate text-xs font-semibold ${on ? "text-navy-900" : "text-navy-400"}`}>{s}</span>
            {n < steps.length && <span className={`h-px flex-1 ${done ? "bg-success-500" : "bg-navy-100"}`} aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

export function AuthShell({ title, subtitle, children, footer, portal, step }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; portal?: string; step?: 1 | 2 | 3 }) {
  // Facts come from the database (classes, exams, free tests).
  const f = useCatalogFacts();
  const FACTS = [
    { icon: GraduationCap, k: f.classRange, v: "All boards" },
    { icon: Trophy, k: `${f.examCount} entrance exams`, v: f.examNames.slice(0, 3).join(" · ") },
    { icon: Sparkles, k: `${f.freeTests} free tests`, v: "class or entrance" },
  ];
  return (
    <div className="relative isolate flex min-h-[100svh] flex-col overflow-hidden text-white">
      <HeroBackground />
      <div className="absolute inset-0 -z-10 bg-navy-950/35" aria-hidden />

      <header className="container flex h-16 shrink-0 items-center justify-between">
        <Logo href="/" light />
        <div className="flex items-center gap-3">
          <DemoNotice compact />
          <Link href="/" className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-sm font-medium text-white/85 transition hover:bg-white/10 hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
        </div>
      </header>

      <main id="main" className="container flex flex-1 items-start py-8 sm:pt-[9vh]">
        <div className="flex w-full items-start justify-center gap-12 xl:justify-between">
          {/* Brand pitch (large screens) */}
          <motion.div initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.4, ease: "easeOut" }} className="hidden max-w-xl flex-1 pt-6 xl:block">
            <p className="flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-accent-300">
              <span className="h-px w-8 bg-accent-400" />
              Adaptive online tests
            </p>
            <h2 className="mt-5 font-display text-[44px] font-bold leading-[1.08] xl:text-[52px]">
              Practice smarter.
              <br />
              <span className="text-accent-400">Score higher.</span>
            </h2>
            <p className="mt-4 max-w-md text-[16px] leading-relaxed text-navy-200">Tests that adapt to your level, from Class 1 to NEET and JEE — with a clear report after every attempt.</p>

            <div className="mt-8 grid max-w-lg grid-cols-3 gap-3">
              {FACTS.map((f) => (
                <div key={f.k} className="rounded-2xl border border-white/10 bg-navy-950/50 p-4">
                  <f.icon className="h-5 w-5 text-accent-300" />
                  <p className="mt-3 text-sm font-semibold">{f.k}</p>
                  <p className="text-xs text-navy-300">{f.v}</p>
                </div>
              ))}
            </div>

            <ul className="mt-8 space-y-4">
              {FEATURES.map((x) => (
                <li key={x.t} className="flex gap-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10">
                    <x.icon className="h-4 w-4 text-accent-300" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{x.t}</p>
                    <p className="text-sm text-navy-300">{x.d}</p>
                  </div>
                </li>
              ))}
            </ul>
          </motion.div>

          {/* Form card */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: "easeOut" }} className="w-full max-w-[480px] shrink-0">
            <div className="rounded-[24px] border border-white/60 bg-white px-6 py-6 text-navy-900 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.65)] sm:px-9 sm:py-7">
              {step && <SignupSteps current={step} />}
              <h1 className="font-display text-[26px] font-bold leading-tight text-navy-900">{title}</h1>
              {subtitle && <div className="mt-1 text-sm text-navy-500">{subtitle}</div>}
              {step === 1 && (
                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 rounded-xl bg-accent-50 px-3.5 py-2.5 text-xs font-semibold text-navy-800 ring-1 ring-inset ring-accent-200/70">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-accent-600" /> {f.freeTests} free tests included
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-success-600" /> No card needed
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-success-600" /> Takes a minute
                  </span>
                </div>
              )}
              <div className="mt-5">{children}</div>
              {footer && <div className="mt-4 border-t border-navy-100 pt-4 text-center text-sm text-navy-500">{footer}</div>}
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2 xl:hidden">
              {FACTS.map((f) => (
                <span key={f.k} className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-navy-950/50 px-3 py-1 text-xs font-medium text-white/85">
                  <f.icon className="h-3.5 w-3.5 text-accent-300" /> {f.k}
                </span>
              ))}
            </div>
          </motion.div>
        </div>
      </main>

      <p className="flex shrink-0 items-center justify-center gap-1.5 pb-5 text-xs text-white/55">
        <Lock className="h-3 w-3" /> Secure sign-in · SkillSphere
      </p>
    </div>
  );
}
