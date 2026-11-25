"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { LayoutDashboard, LogIn, LogOut, Menu, X } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { ButtonLink } from "@/components/common/Button";
import { useAuth } from "@/contexts/AuthContext";
import { useLandingLinks } from "@/contexts/SiteContext";
import { greetingName } from "@/utils/format";
import { cn } from "@/utils/cn";
import { LanguageMenu } from "@/components/common/PreferenceControls";

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { status, user, signout } = useAuth();
  const links = useLandingLinks();
  const LINKS = [
    { href: links.home, label: "Home" },
    { href: links.section("categories"), label: "Explore Tests" },
    { href: links.section("how-it-works"), label: "How It Works" },
    { href: links.section("pricing"), label: "Pricing" },
    { href: links.section("about"), label: "About" },
  ];
  const appHome = user && user.role !== "student" ? "/super-admin" : links.dashboard;
  const authed = status === "authenticated" && !!user;
  // While the saved session is being checked, keep the space but show nothing (no Sign In flash).
  const checking = status === "loading";

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // At the top the navbar sits over the dark hero video → light text; after scrolling it becomes a white bar.
  const onDark = !scrolled;
  const ghost = onDark ? "border border-white/30 text-white hover:bg-white/10 hover:text-white" : "border border-navy-200";

  return (
    <header className={cn("sticky top-0 z-50 transition-all duration-300", scrolled ? "border-b border-navy-100/80 bg-white/80 backdrop-blur-xl" : "bg-transparent")}>
      <nav className="container flex h-16 items-center justify-between" aria-label="Main">
        <div className="flex min-w-0 items-center gap-3">
          <Logo href={links.home} light={onDark} />
        </div>
        <ul className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={cn("rounded-lg px-3 py-2 text-sm font-medium transition", onDark ? "text-white/80 hover:bg-white/10 hover:text-white" : "text-navy-600 hover:bg-navy-100/60 hover:text-navy-900")}>
                {l.label}
              </Link>
            </li>
          ))}
        </ul>

        {/* Desktop */}
        <div className="hidden min-w-[200px] items-center justify-end gap-2 md:flex">
          <LanguageMenu dark={onDark} />
          {checking ? (
            <span className="h-9 w-[200px]" aria-hidden />
          ) : authed ? (
            <>
              <ButtonLink href={appHome} size="sm" variant={onDark ? "accent" : "primary"} leftIcon={<LayoutDashboard className="h-4 w-4" />}>
                {greetingName(user.name)} · Dashboard
              </ButtonLink>
              <button onClick={() => void signout()} title="Sign out" aria-label="Sign out" className={cn("grid h-9 w-9 place-items-center rounded-xl transition", ghost)}>
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <ButtonLink href={links.signin} variant="ghost" size="sm" leftIcon={<LogIn className="h-4 w-4" />} className={ghost}>
                Sign In
              </ButtonLink>
              <ButtonLink href={links.signup} size="sm" variant={onDark ? "accent" : "primary"}>
                Get Started
              </ButtonLink>
            </>
          )}
        </div>

        {/* Mobile */}
        <div className="flex items-center gap-1.5 md:hidden">
          <LanguageMenu dark={onDark} />
          {checking ? (
            <span className="h-8 w-[88px]" aria-hidden />
          ) : authed ? (
            <ButtonLink href={appHome} size="sm" variant={onDark ? "accent" : "primary"} leftIcon={<LayoutDashboard className="h-3.5 w-3.5" />}>
              Dashboard
            </ButtonLink>
          ) : (
            <ButtonLink href={links.signin} size="sm" variant={onDark ? "accent" : "primary"} leftIcon={<LogIn className="h-3.5 w-3.5" />}>
              Sign In
            </ButtonLink>
          )}
          <button
            className={cn("rounded-lg p-2", onDark ? "text-white hover:bg-white/10" : "text-navy-700 hover:bg-navy-100")}
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div id="mobile-menu" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b border-navy-100 bg-white md:hidden">
            <div className="container space-y-1 py-4">
              {LINKS.map((l) => (
                <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 text-[15px] font-medium text-navy-700 hover:bg-navy-50">
                  {l.label}
                </Link>
              ))}
              <div className="grid grid-cols-2 gap-2 pt-3">
                {authed ? (
                  <>
                    <ButtonLink href={appHome}>Dashboard</ButtonLink>
                    <button
                      onClick={() => {
                        setOpen(false);
                        void signout();
                      }}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-navy-200 text-sm font-semibold text-navy-800 hover:bg-navy-50"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </>
                ) : (
                  <>
                    <ButtonLink href={links.signin} variant="outline" onClick={() => setOpen(false)}>
                      Sign In
                    </ButtonLink>
                    <ButtonLink href={links.signup}>Get Started</ButtonLink>
                  </>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
