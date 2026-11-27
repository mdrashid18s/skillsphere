"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { LayoutDashboard, LogIn, LogOut, Menu, PlayCircle, Settings, ShieldCheck, UserRound, X } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { Button, ButtonLink } from "@/components/common/Button";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { useLandingLinks } from "@/contexts/SiteContext";
import { greetingName } from "@/utils/format";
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
    { href: links.home, label: "Home" },
    { href: links.section("categories"), label: "Explore Courses" },
    { href: links.section("how-it-works"), label: "How It Works" },
    { href: links.section("pricing"), label: "Pricing" },
    { href: links.section("about"), label: "About" },
    { href: "/contact", label: "Contact Us" },
  ];
  const appHome = user && user.role !== "student" ? "/super-admin" : links.dashboard;
  const authed = status === "authenticated" && !!user;
  // While the saved session is being checked, keep the space but show nothing (no Sign In flash).
  const checking = status === "loading";

  const accountEntries: MenuEntry[] = user
    ? [
        { label: "Dashboard", icon: LayoutDashboard, href: appHome },
        { label: "Start a Test", icon: PlayCircle, href: "/test/start" },
        { label: "My Profile", icon: UserRound, href: "/profile" },
        { label: "Settings", icon: Settings, href: "/dashboard/settings" },
        ...(user.role !== "student" ? [{ label: "Admin Panel", icon: ShieldCheck, href: "/super-admin" }] : []),
        { label: "Sign Out", icon: LogOut, danger: true, onSelect: () => void signout() },
      ]
    : [];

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
            <span className="h-9 w-[180px]" aria-hidden />
          ) : authed && user ? (
            <AccountMenu
              name={user.name}
              email={user.email}
              role={user.role === "super_admin" ? "Super Admin" : "Student"}
              entries={accountEntries}
              dark={onDark}
            />
          ) : (
            <>
              <Button onClick={() => openAuthModal({ view: "signin" })} variant="ghost" size="sm" leftIcon={<LogIn className="h-4 w-4" />} className={ghost}>
                Sign In
              </Button>
              <Button onClick={() => openAuthModal({ view: "signup" })} size="sm" variant="accent">
                Get Started
              </Button>
            </>
          )}
        </div>

        {/* Mobile */}
        <div className="flex items-center gap-1.5 md:hidden">
          <LanguageMenu dark={onDark} />
          {checking ? (
            <span className="h-8 w-[88px]" aria-hidden />
          ) : authed && user ? (
            <AccountMenu
              name={user.name}
              email={user.email}
              role={user.role === "super_admin" ? "Super Admin" : "Student"}
              entries={accountEntries}
              dark={onDark}
            />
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
              <div className="pt-3 border-t border-navy-100 mt-2">
                {authed && user ? (
                  <div className="space-y-1">
                    <div className="mb-2 flex items-center gap-3 rounded-xl bg-navy-50 p-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-navy-900">{user.name}</p>
                        <p className="truncate text-xs text-navy-500">{user.email}</p>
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
