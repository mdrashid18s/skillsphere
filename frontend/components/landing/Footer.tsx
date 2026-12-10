"use client";

import { useCatalogFacts } from "./useCatalogFacts";

import Link from "next/link";
import { ArrowRight, ClipboardList, Sparkles, Target, TrendingUp } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { ScrollToTop } from "@/components/common/ScrollToTop";
import { Button, ButtonLink } from "@/components/common/Button";
import { useLandingLinks } from "@/contexts/SiteContext";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { useAuth } from "@/contexts/AuthContext";
import { CLASSES_PATH } from "@/utils/catalogPaths";

export function Footer() {
  const facts = useCatalogFacts();
  const links = useLandingLinks();
  const { openAuthModal } = useAuthModal();
  const { status, user } = useAuth();
  const authed = status === "authenticated" && !!user;
  const cat = links.courses;
  const isStudent = user?.role === "student";
  const cta = !authed
    ? {
        eyebrow: "Free to start",
        title: `Start with ${facts.freeTests} free tests today`,
        text: "Sign up in a minute, take a test made for your level, and see exactly where you stand.",
        points: [
          { icon: Target, label: "Tests at your level" },
          { icon: ClipboardList, label: "Detailed report" },
          { icon: TrendingUp, label: "Track your progress" },
        ],
      }
    : isStudent
      ? {
          eyebrow: "Keep practising",
          title: "Ready for your next test?",
          text: "Every test adapts to how you answer and ends with a clear report on what to revise next.",
          points: [
            { icon: Target, label: "Adapts to your level" },
            { icon: ClipboardList, label: "Instant detailed report" },
            { icon: TrendingUp, label: "Percentage that grows" },
          ],
        }
      : {
          eyebrow: "Admin",
          title: "Everything runs from your admin panel",
          text: "Students, results, packages and test logs, all in one place.",
          points: [
            { icon: ClipboardList, label: "Results and reports" },
            { icon: TrendingUp, label: "Student progress" },
          ],
        };
  const COLS = [
    {
      title: "Platform",
      links: [
        ["Explore courses", cat, "Browse Classes 1–12 and Entrance Exam Courses"],
        ["How it works", links.howItWorks, "Learn How SkillSphere Adaptive Tests Work"],
        ["Pricing", links.pricing, "SkillSphere Free Mock Tests & Package Prices"],
        ["Sign up", links.signup, "Create Free Student Account on SkillSphere"],
        ["Sign in", links.signin, "Sign In to SkillSphere Portal"],
      ],
    },
    {
      title: "Tests",
      links: [
        ["Classes", CLASSES_PATH, "Class 1 to 12 Chapter-Wise Online Tests (CBSE, ICSE & State Boards)"],
        ["Entrance exams", "/tests/entrance", "Competitive Entrance Exam Mock Tests — NEET, JEE, BITSAT & CUET"],
        ["NEET", "/tests/entrance/neet", "NEET UG Free Mock Tests — NTA Biology, Physics & Chemistry"],
        ["JEE Main", "/tests/entrance/jee-main", "JEE Main Free Online Mock Test Series — Physics, Chemistry & Maths"],
        ["BITSAT", "/tests/entrance/bitsat", "BITSAT Online Mock Tests — PCM, English & Logical Reasoning"],
      ],
    },
    {
      title: "Company",
      links: [
        ["About", links.about, "Why Choose SkillSphere Adaptive Test Platform"],
        ["Refund policy", "/refund-policy", "SkillSphere Package Refund Policy"],
        ["Contact us", links.contact, "Contact SkillSphere Support Team"],
        ["Sitemap", "/site-map", "SkillSphere HTML Sitemap — All Classes, Exams & Pages"],
        ["Privacy Policy", "/privacy", "SkillSphere Privacy Policy & Student Data Protection"],
        ["Terms of Use", "/terms", "SkillSphere Terms of Use & Exam Rules"],
      ],
    },
  ];

  return (
    <>
    <footer>
      <div className="container py-12 sm:py-14">
        <div className="relative overflow-hidden rounded-[28px] bg-[linear-gradient(120deg,#18202F_0%,#1C2541_45%,#2E3E78_100%)] px-6 py-9 sm:px-12 sm:py-10">
          {/* soft glows, a dot grid fading out from the centre and a ring on each side */}
          <div className="pointer-events-none absolute -left-24 -top-28 h-80 w-80 rounded-full bg-royal-400/15 blur-3xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-28 -right-24 h-80 w-80 rounded-full bg-royal-400/20 blur-3xl" aria-hidden />
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1.2px)] [background-size:20px_20px] [mask-image:radial-gradient(70%_80%_at_50%_50%,transparent_35%,black)]"
            aria-hidden
          />
          <div className="pointer-events-none absolute -left-28 top-1/2 hidden h-[320px] w-[320px] -translate-y-1/2 rounded-full border border-white/[0.07] lg:block" aria-hidden />
          <div className="pointer-events-none absolute -right-28 top-1/2 hidden h-[320px] w-[320px] -translate-y-1/2 rounded-full border border-white/[0.07] lg:block" aria-hidden />

          <div className="relative mx-auto flex max-w-4xl flex-col items-center text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12.5px] font-semibold text-gold-300 ring-1 ring-inset ring-white/15">
              <Sparkles className="h-3.5 w-3.5" /> {cta.eyebrow}
            </span>
            <h2 className="mt-3 font-display text-[28px] font-extrabold leading-[1.15] tracking-tight text-white sm:text-[38px]">{cta.title}</h2>
            <p className="mt-2.5 text-[15.5px] leading-relaxed text-navy-200 lg:whitespace-nowrap">{cta.text}</p>
            <ul className="mt-5 flex flex-wrap justify-center gap-2 sm:gap-2.5">
              {cta.points.map(({ icon: Icon, label }) => (
                <li key={label} className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] px-2.5 py-1.5 text-[12.5px] font-medium text-white/90 ring-1 ring-inset ring-white/10 sm:gap-2 sm:px-3.5 sm:py-2 sm:text-[13.5px]">
                  <Icon className="h-4 w-4 shrink-0 text-royal-300" /> {label}
                </li>
              ))}
            </ul>

            {/* The one action, centred at the bottom. */}
            {authed ? (
              <ButtonLink
                href={isStudent ? "/test/start" : "/super-admin"}
                variant="white"
                size="lg"
                className="mt-7 h-[52px] min-w-[220px] justify-center rounded-full px-8 text-[15px] shadow-[0_14px_30px_-12px_rgba(0,0,0,0.55)]"
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                {isStudent ? "Start a test" : "Open admin panel"}
              </ButtonLink>
            ) : (
              <Button
                onClick={() => openAuthModal({ view: "signup" })}
                variant="white"
                size="lg"
                className="mt-7 h-[52px] min-w-[220px] justify-center rounded-full px-8 text-[15px] shadow-[0_14px_30px_-12px_rgba(0,0,0,0.55)]"
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Create free account
              </Button>
            )}
          </div>
        </div>
      </div>
      <div className="border-t border-navy-100 bg-white">
        {/* Phones: the brand across the top, the link groups two per row below it. */}
        <div className="container grid grid-cols-2 gap-x-6 gap-y-8 py-10 sm:gap-10 sm:py-12 md:grid-cols-[1.5fr_repeat(3,1fr)]">
          <div className="col-span-2 md:col-span-1">
            <Logo href={links.home} />
            <p className="mt-4 max-w-xs text-sm text-navy-500">Adaptive online tests for school students and competitive exam aspirants.</p>
          </div>
          {COLS.map((c) => (
            <div key={c.title}>
              <p className="text-sm font-semibold text-navy-900">{c.title}</p>
              <ul className="mt-3 space-y-2">
                {c.links.map(([label, href, linkTitle]) => (
                  <li key={label}>
                    <Link href={href as string} title={(linkTitle as string) ?? `${label} — SkillSphere`} className="text-sm text-navy-500 hover:text-navy-900">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-navy-100 bg-white">
          <div className="container flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 py-6 text-center text-xs text-navy-500">
            <span>© {new Date().getFullYear()} SkillSphere. All rights reserved.</span>
            <span className="hidden text-navy-300 sm:inline" aria-hidden>·</span>
            <span>
              Designed & Developed by{" "}
              <a
                href="http://areezsoftware.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-bold text-[#1C2541] hover:text-[#28335A] visited:text-[#1C2541] active:text-[#1C2541] focus:text-[#1C2541] no-underline hover:no-underline visited:no-underline active:no-underline transition-colors"
                style={{ color: "#1C2541", textDecoration: "none" }}
              >
                Areez Software
              </a>
            </span>
          </div>
        </div>
      </div>
    </footer>
    {/* Floating back-to-top button (soft-cyan scroll-progress ring) on every public page with this footer. */}
    <ScrollToTop />
    </>
  );
}
