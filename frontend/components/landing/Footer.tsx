"use client";

import { useCatalogFacts } from "./useCatalogFacts";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { Button, ButtonLink } from "@/components/common/Button";
import { useLandingLinks } from "@/contexts/SiteContext";
import { useAuthModal } from "@/contexts/AuthModalContext";

export function Footer() {
  const facts = useCatalogFacts();
  const links = useLandingLinks();
  const { openAuthModal } = useAuthModal();
  const cat = links.section("categories");
  const COLS = [
    { title: "Platform", links: [["Explore courses", cat], ["How it works", links.section("how-it-works")], ["Sign up", links.signup], ["Sign in", links.signin]] },
    { title: "Tests", links: [["Classes", "/tests/class"], ["Entrance exams", "/tests/entrance"], ["NEET", "/tests/entrance/neet"], ["JEE Main", "/tests/entrance/jee-main"], ["BITSAT", "/tests/entrance/bitsat"]] },
    { title: "Company", links: [["About", links.section("about")], ["Privacy", "/#"], ["Terms", "/#"], ["Contact us", "/contact"]] },
  ];

  return (
    <footer>
      <div className="container py-16">
        <div className="relative overflow-hidden rounded-3xl bg-navy-950 px-6 py-12 text-center sm:px-12">
          <div className="absolute inset-0 bg-[radial-gradient(50%_80%_at_20%_0%,rgba(201,162,77,0.10),transparent),radial-gradient(40%_70%_at_90%_100%,rgba(120,140,180,0.10),transparent)]" aria-hidden />
          <div className="relative">
            <h2 className="text-2xl font-bold text-white sm:text-3xl">Your first test takes {facts.minutes} minutes. The insight lasts much longer.</h2>
            <p className="mx-auto mt-3 max-w-xl text-navy-300">Create a free account and see where you stand today.</p>
            <Button onClick={() => openAuthModal({ view: "signup" })} variant="accent" size="lg" className="mt-8" rightIcon={<ArrowRight className="h-4 w-4" />}>
              Start Your Free Trial
            </Button>
          </div>
        </div>
      </div>
      <div className="border-t border-navy-100 bg-white">
        <div className="container grid gap-10 py-12 md:grid-cols-[1.5fr_repeat(3,1fr)]">
          <div>
            <Logo href={links.home} />
            <p className="mt-4 max-w-xs text-sm text-navy-500">Adaptive online tests for school students and competitive exam aspirants.</p>
          </div>
          {COLS.map((c) => (
            <div key={c.title}>
              <p className="text-sm font-semibold text-navy-900">{c.title}</p>
              <ul className="mt-3 space-y-2">
                {c.links.map(([label, href]) => (
                  <li key={label}>
                    <Link href={href as string} className="text-sm text-navy-500 hover:text-navy-900">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-navy-100">
          <p className="container py-6 text-xs text-navy-400">© {new Date().getFullYear()} SkillSphere. Skill scores are practice indicators, not official academic grades.</p>
        </div>
      </div>
    </footer>
  );
}
