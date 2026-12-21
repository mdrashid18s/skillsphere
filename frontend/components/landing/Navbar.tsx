"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "@/hooks/usePathname";

import { AnimatePresence, motion } from "framer-motion";
import { LayoutDashboard, LogIn, LogOut, Menu, PlayCircle, Settings, ShieldCheck, UserRound, X } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { Button, ButtonLink } from "@/components/common/Button";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { useLandingLinks } from "@/contexts/SiteContext";
import { formatStudentId, greetingName } from "@/utils/format";
import { cn } from "@/utils/cn";
import { LanguageMenu } from "@/components/common/PreferenceControls";
import { AccountMenu, type MenuEntry } from "@/components/common/PortalChrome";

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const { status, user, signout } = useAuth();
  const { openAuthModal } = useAuthModal();
  const links = useLandingLinks();
  const LINKS = [
    { href: links.home, label: "Home", title: "SkillSphere Home — Online Adaptive Mock Tests for Classes 1–12 & Entrance Exams" },
    // Each item opens its own page (the home page keeps a short version of each section).
    { href: links.courses, label: "Explore Courses", title: "Explore School Class 1–12 & Entrance Exam Mock Tests" },
    { href: links.howItWorks, label: "How It Works", title: "How SkillSphere Adaptive Testing Works" },
    { href: links.pricing, label: "Pricing", title: "SkillSphere Free Mock Tests & Subject Plans" },
    { href: links.about, label: "About", title: "Why Students Trust SkillSphere Online Test Portal" },
    { href: links.contact, label: "Contact Us", title: "Contact SkillSphere Support Team" },
  ];
  const appHome = user && user.role !== "student" ? "/dashboard" : links.dashboard;
  const authed = status === "authenticated" && !!user;
  // While the saved session is being checked, keep the space but show nothing (no Sign In flash).
  const checking = status === "loading";

  const accountEntries: MenuEntry[] = user
    ? user.role === "student"
      ? [
          { label: "Dashboard", icon: LayoutDashboard, href: appHome },
          { label: "Start a Test", icon: PlayCircle, href: "/test/start" },
          { label: "My Profile", icon: UserRound, href: "/profile" },
          { label: "Settings", icon: Settings, href: "/dashboard/settings" },
          { label: "Sign Out", icon: LogOut, danger: true, onSelect: () => void signout() },
        ]
      : [
          { label: "Dashboard", icon: ShieldCheck, href: "/dashboard" },
          { label: "My Profile", icon: UserRound, href: "/dashboard/profile" },
          { label: "Account", icon: Settings, href: "/dashboard/account" },
          { label: "Sign Out", icon: LogOut, danger: true, onSelect: () => void signout() },
        ]
    : [];

  // The selected link is the current page; class and exam pages count as "Explore Courses".
  const pathname = usePathname();
  const onCatalog = pathname.startsWith("/classes") || pathname.startsWith("/tests/");
  const activeHref = onCatalog ? links.courses : (LINKS.find((l) => l.href === pathname)?.href ?? null);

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
          {/* Small phones: a smaller wordmark under 400px and the mark alone under 360px, so the language,
              Sign In and menu buttons never sit on top of the name. */}
          <Logo href={links.home} light={onDark} lightAccentClassName="text-navy-200" className="max-[399px]:gap-2 max-[399px]:[&>span]:text-[17px] max-[359px]:[&>span]:sr-only" />
        </div>
        {/* The links need a wide screen; below that they move into the ☰ menu so Sign In always stays visible. */}
        <ul className="hidden items-center gap-1 xl:flex">
          {LINKS.map((l) => {
            const active = activeHref === l.href;
            return (
              <li key={l.href}>
                <Link
                  href={l.href}
                  title={l.title}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "block rounded-lg border px-3 py-1.5 text-sm font-medium transition",
                    active
                      ? onDark
                        ? "border-royal-500/75 bg-royal-600/30 text-white shadow-[0_0_14px_-4px_rgba(62,85,200,0.5)] backdrop-blur-sm"
                        : "border-accent-400 bg-accent-400 text-white shadow-[0_6px_16px_-8px_rgba(28,37,65,0.7)]"
                      : onDark
                        ? "border-transparent text-white/80 hover:border-white/40 hover:text-white active:border-royal-500/75 active:bg-royal-600/30 active:text-white"
                        : "border-transparent text-navy-600 hover:border-navy-300 hover:text-navy-900 active:border-accent-400 active:bg-accent-400 active:text-white",
                  )}
                >
                  {l.label}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Desktop */}
        <div className="hidden min-w-[200px] items-center justify-end gap-2 md:flex">
          <LanguageMenu dark={onDark} />
          {checking ? (
            <span className="h-9 w-[180px]" aria-hidden />
          ) : authed && user ? (
            <AccountMenu
              name={user.name}
              idBadge={user.role === "student" ? formatStudentId(user.code) : undefined}
              email={user.role === "student" ? undefined : user.email}
              role={user.role === "student" ? "Student" : (user.roleName ?? "Super Admin")}
              entries={accountEntries}
              dark={onDark}
            />
          ) : (
            <>
              <Button onClick={() => openAuthModal({ view: "signin" })} variant="ghost" size="sm" leftIcon={<LogIn className="h-4 w-4" />} className={ghost}>
                Sign In
              </Button>
              <Button onClick={() => openAuthModal({ view: "signup" })} size="sm" variant="accent" className={onDark ? "bg-royal-600 text-white shadow-[0_6px_18px_-10px_rgba(62,85,200,0.55)] hover:bg-royal-500 hover:text-white" : undefined}>
                Get Started
              </Button>
            </>
          )}
          {/* Medium screens: the links sit in the ☰ menu. */}
          <button
            className={cn("rounded-lg p-2 xl:hidden", onDark ? "text-white hover:bg-white/10" : "text-navy-700 hover:bg-navy-100")}
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile */}
        <div className="flex shrink-0 items-center gap-1 min-[400px]:gap-1.5 md:hidden">
          <LanguageMenu dark={onDark} />
          {checking ? (
            <span className="h-8 w-[88px]" aria-hidden />
          ) : authed && user ? (
            <AccountMenu
              name={user.name}
              idBadge={user.role === "student" ? formatStudentId(user.code) : undefined}
              email={user.role === "student" ? undefined : user.email}
              role={user.role === "student" ? "Student" : (user.roleName ?? "Super Admin")}
              entries={accountEntries}
              dark={onDark}
            />
          ) : (
            <ButtonLink href={links.signin} size="sm" variant="primary" className={onDark ? "bg-royal-600 text-white shadow-[0_6px_18px_-10px_rgba(62,85,200,0.55)] hover:bg-royal-500 hover:text-white" : undefined} leftIcon={<LogIn className="h-3.5 w-3.5" />}>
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
          <motion.div id="mobile-menu" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b border-navy-100 bg-white xl:hidden">
            <div className="container space-y-1 py-4">
              {LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  aria-current={activeHref === l.href ? "page" : undefined}
                  className={cn(
                    "block rounded-lg border px-3 py-2.5 text-[15px] font-medium transition",
                    activeHref === l.href ? "border-accent-400 bg-accent-400 text-white" : "border-transparent text-navy-700 hover:border-navy-300 active:bg-accent-400 active:text-white",
                  )}
                >
                  {l.label}
                </Link>
              ))}
              <div className="mt-2 border-t border-navy-100 pt-3 md:hidden">
                {authed && user ? (
                  <div className="space-y-1">
                    <div className="mb-2 flex items-center gap-3 rounded-xl bg-navy-50 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900">
                          <span className="truncate">{user.name}</span>
                          {user.role === "student" && (
                            <span translate="no" className="shrink-0 font-mono text-[10.5px] font-medium text-navy-400">
                              ({formatStudentId(user.code)})
                            </span>
                          )}
                        </p>
                        {user.role !== "student" && <p className="truncate text-xs text-navy-500">{user.email}</p>}
                      </div>
                    </div>
                    {accountEntries.map((e) =>
                      e.href ? (
                        <Link
                          key={e.label}
                          href={e.href}
                          onClick={() => setOpen(false)}
                          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold text-navy-800 hover:bg-navy-50"
                        >
                          <e.icon className="h-4 w-4 text-navy-500" /> {e.label}
                        </Link>
                      ) : (
                        <button
                          key={e.label}
                          onClick={() => {
                            setOpen(false);
                            e.onSelect?.();
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold text-danger-600 hover:bg-danger-50"
                        >
                          <e.icon className="h-4 w-4 text-danger-500" /> {e.label}
                        </button>
                      )
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={() => { setOpen(false); openAuthModal({ view: "signin" }); }}>
                      Sign In
                    </Button>
                    <Button variant="accent" onClick={() => { setOpen(false); openAuthModal({ view: "signup" }); }}>
                      Get Started
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
