"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronDown, Menu, X, type LucideIcon } from "lucide-react";
import { Avatar } from "@/components/common/Avatar";
import { DemoNotice } from "@/components/common/DemoNotice";
import { cn } from "@/utils/cn";
import { usePrefs } from "@/contexts/PreferencesContext";
import { FontSizeControl, LanguageMenu } from "./PreferenceControls";
import { LogoMark } from "./Logo";

/*
 * Shared "portal chrome" for the student portal, the school admin and the super admin:
 * a white sidebar with the two-tone brand, grouped navigation (gold pill on the active item) and a white top bar
 * with the current page name, today's date and the account menu. Same look in every portal.
 */

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}

export function SidebarNav({ groups, onNavigate, label }: { groups: NavGroup[]; onNavigate?: () => void; label: string }) {
  return (
    <nav className="scrollbar-thin -mx-1 flex-1 overflow-y-auto px-1 pb-2" aria-label={label}>
      {groups.map((g) => (
        <div key={g.label} className="mt-5 first:mt-1">
          <p className="px-4 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-navy-400">{g.label}</p>
          <ul className="mt-1.5 space-y-1">
            {g.items.map((n) => (
              <li key={n.to}>
                <Link
                  href={n.to}
                  onClick={onNavigate}
                  aria-current={n.active ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center gap-3.5 rounded-xl px-4 py-2.5 text-[14.5px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400/60",
                    n.active ? "font-semibold text-navy-950" : "font-medium text-navy-600 hover:bg-[#FFF8E9] hover:text-navy-900",
                  )}
                >
                  {/* Gold pill behind the active item; it slides to the new item on navigation. */}
                  {n.active && (
                    <motion.span
                      layoutId={`pill-${label}`}
                      className="absolute inset-0 rounded-xl bg-[linear-gradient(135deg,#EDD089_0%,#D4AE58_55%,#C29B47_100%)] shadow-[0_8px_18px_-10px_rgba(169,132,58,0.85),inset_0_1px_0_rgba(255,255,255,0.45)]"
                      transition={{ type: "spring", stiffness: 420, damping: 36 }}
                    />
                  )}
                  <n.icon className={cn("relative h-5 w-5 shrink-0", n.active ? "text-navy-950" : "text-navy-500 group-hover:text-navy-800")} />
                  <span className="relative truncate">{n.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Brand block at the top of the sidebar: logo, two-tone name, portal name and version. */
export function SidebarBrand({ href, subtitle, version = "V2.0" }: { href: string; subtitle: string; version?: string }) {
  return (
    <div className="-mx-4 -mt-5 mb-4 flex items-center gap-3 border-b border-navy-100 px-5 py-4">
      <Link href={href} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-400/60" aria-label="SkillSphere home">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-navy-900 shadow-[0_6px_14px_-6px_rgba(24,32,47,0.6)] ring-2 ring-accent-300/60">
          <LogoMark className="h-7 w-7" />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-display text-[19px] font-extrabold leading-tight tracking-tight">
            <span className="text-navy-900">Skill</span>
            <span className="text-accent-500">Sphere</span>
          </span>
          <span className="block truncate text-xs font-medium text-navy-500">{subtitle}</span>
        </span>
      </Link>
      <span className="shrink-0 rounded-md border border-success-500/30 bg-success-50 px-1.5 py-0.5 text-[11px] font-bold text-success-700">{version}</span>
    </div>
  );
}

/** Identity block under the brand: who is signed in to this portal. */
export function SidebarIdentity({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-4 flex items-center gap-3 rounded-xl border border-navy-100 bg-surface p-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[linear-gradient(135deg,#EDD089,#C9A24D)] font-display text-sm font-bold text-navy-950">
        {title
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0])
          .join("")
          .toUpperCase()}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-navy-900">{title}</p>
        <p className="truncate text-[11px] text-navy-500">{subtitle}</p>
      </div>
    </div>
  );
}

const SIDEBAR_BG = "bg-white border-r border-navy-100 shadow-[4px_0_24px_-18px_rgba(24,32,47,0.25)]";
/** Fixed sidebar on desktop + slide-in drawer on mobile. */
export function PortalFrame({ sidebar, header, children, drawer, setDrawer }: { sidebar: ReactNode; header: ReactNode; children: ReactNode; drawer: boolean; setDrawer: (o: boolean) => void }) {
  return (
    <div className="min-h-screen lg:pl-[264px] print:pl-0">
      <aside className={cn("fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col px-4 py-5 lg:flex print:!hidden", SIDEBAR_BG)}>{sidebar}</aside>
      <AnimatePresence>
        {drawer && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-navy-950/50 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 380, damping: 38 }} className={cn("absolute inset-y-0 left-0 flex w-[280px] flex-col px-4 py-5 shadow-2xl", SIDEBAR_BG)}>
              <button onClick={() => setDrawer(false)} className="absolute right-3 top-5 z-10 rounded-lg p-1.5 text-navy-500 hover:bg-navy-50 hover:text-navy-900" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
              {sidebar}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
      <div className="print:hidden">{header}</div>
      {children}
    </div>
  );
}

function today(locale: string) {
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date());
}

/** Top bar: menu button (mobile), section › page, date, extras and the account menu. */
export function TopBar({ section, page, onMenu, right }: { section: string; page: string; onMenu: () => void; right?: ReactNode }) {
  const { t, locale } = usePrefs();
  const [date, setDate] = useState("");
  useEffect(() => setDate(today(locale)), [locale]); // client only (avoids a server/client date mismatch)
  return (
    <header className="sticky top-0 z-30 border-b border-navy-100 bg-white/90 backdrop-blur-xl">
      <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button onClick={onMenu} className="-ml-1 rounded-lg p-2 text-navy-600 hover:bg-navy-50 lg:hidden" aria-label={t("nav.openMenu")}>
            <Menu className="h-5 w-5" />
          </button>
          {/* Only the portal name here: each page shows its own title once, in its page header.
              The current page stays highlighted in the sidebar. */}
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.14em] text-navy-400">{section}</p>
            <span className="sr-only">{page}</span>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <DemoNotice compact className="hidden sm:inline-flex" />
          {date && (
            <span className="hidden items-center gap-1.5 rounded-lg border border-navy-100 bg-surface px-2.5 py-1.5 text-xs font-medium text-navy-600 xl:inline-flex">
              <CalendarDays className="h-3.5 w-3.5 text-navy-400" /> {date}
            </span>
          )}
          <FontSizeControl />
          <LanguageMenu />
          {right}
        </div>
      </div>
    </header>
  );
}

export interface MenuEntry {
  label: string;
  icon: LucideIcon;
  href?: string;
  onSelect?: () => void;
  danger?: boolean;
}

/** Avatar button + dropdown with the account's actions. */
export function AccountMenu({
  name,
  email,
  role,
  entries,
  dark = false,
}: {
  name: string;
  email?: string;
  role: string;
  entries: MenuEntry[];
  dark?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", h);
    document.addEventListener("keydown", k);
    return () => {
      document.removeEventListener("mousedown", h);
      document.removeEventListener("keydown", k);
    };
  }, []);
  const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition";
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex items-center gap-2.5 rounded-xl border p-1 pr-2.5 transition",
          dark
            ? "border-white/20 bg-white/5 text-white hover:border-white/30 hover:bg-white/10"
            : "border-transparent hover:border-navy-100 hover:bg-surface text-navy-900"
        )}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Avatar name={name} size="sm" />
        <span className="hidden text-left leading-tight sm:block">
          <span className={cn("block max-w-[140px] truncate text-sm font-semibold", dark ? "text-white" : "text-navy-900")}>{name}</span>
          <span className={cn("block text-[11px] font-medium", dark ? "text-accent-300" : "text-navy-500")}>{role}</span>
        </span>
        <ChevronDown className={cn("h-4 w-4 transition", dark ? "text-white/70" : "text-navy-400", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }} className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-soft">
            <div className="flex items-center gap-3 border-b border-navy-100 bg-surface px-4 py-3.5">
              <Avatar name={name} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-navy-900">{name}</p>
                {email && <p className="truncate text-xs text-navy-500">{email}</p>}
              </div>
            </div>
            <div className="p-1.5">
              {entries.map((e) =>
                e.href ? (
                  <Link key={e.label} role="menuitem" href={e.href} onClick={() => setOpen(false)} className={cn(item, "text-navy-700 hover:bg-navy-50")}>
                    <e.icon className="h-4 w-4 text-navy-400" /> {e.label}
                  </Link>
                ) : (
                  <button
                    key={e.label}
                    role="menuitem"
                    onClick={() => {
                      setOpen(false);
                      e.onSelect?.();
                    }}
                    className={cn(item, e.danger ? "text-danger-600 hover:bg-danger-50" : "text-navy-700 hover:bg-navy-50")}
                  >
                    <e.icon className={cn("h-4 w-4", e.danger ? "text-danger-500" : "text-navy-400")} /> {e.label}
                  </button>
                ),
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
