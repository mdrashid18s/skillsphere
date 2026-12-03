"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { selectionToQuery } from "@/utils/selection";
import type { TestSelection } from "@/types/catalog";

/** Dark header that sits under the transparent navbar (like the home hero), with breadcrumbs. */
export function PageHero({ crumbs, eyebrow, title, description, children }: { crumbs: { label: string; href?: string }[]; eyebrow?: string; title: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <section className="relative isolate -mt-16 overflow-hidden bg-navy-900 pb-14 pt-28 text-white sm:pb-16 sm:pt-32">
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50%_80%_at_100%_0%,rgba(28,37,65,0.16),transparent),radial-gradient(40%_70%_at_0%_100%,rgba(120,140,180,0.14),transparent)]" aria-hidden />
      <div className="pointer-events-none absolute inset-y-0 right-0 -z-10 w-1/2 bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] bg-[size:22px_22px] [mask-image:linear-gradient(to_left,black,transparent)]" aria-hidden />
      <div className="container">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-sm text-navy-300">
          {crumbs.map((c, i) => (
            <span key={c.label} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-navy-500" />}
              {c.href ? (
                <Link href={c.href} title={`${c.label} — SkillSphere`} aria-label={`Go to ${c.label}`} className="hover:text-white">
                  {c.label}
                </Link>
              ) : (
                <span className="text-white">{c.label}</span>
              )}
            </span>
          ))}
        </nav>
        {eyebrow && (
          <p className="mt-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-royal-300">
            <span className="h-px w-8 bg-accent-400" aria-hidden />
            {eyebrow}
          </p>
        )}
        <h1 className="mt-3 max-w-3xl text-[34px] font-extrabold leading-[1.08] tracking-tight sm:text-[46px]">{title}</h1>
        {description && <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-navy-200">{description}</p>}
        {children}
      </div>
    </section>
  );
}

/**
 * Starts a free mock test: signed in → straight to the test setup with everything preselected;
 * signed out → sign in first, then back to that same test.
 */
export function useStartFreeTest() {
  const { status } = useAuth();
  const router = useRouter();
  const { openAuthModal } = useAuthModal();
  return (sel: TestSelection) => {
    const target = `/test/start?${selectionToQuery(sel)}`;
    if (status === "authenticated") {
      router.push(target);
    } else {
      openAuthModal({
        view: "signup",
        returnUrl: target,
      });
    }
  };
}
