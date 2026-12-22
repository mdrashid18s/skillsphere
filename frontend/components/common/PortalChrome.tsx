"use client";

import { createContext, Fragment, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "@/hooks/usePathname";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Menu, Pin, PinOff, X, type LucideIcon } from "lucide-react";
import { Avatar } from "@/components/common/Avatar";
import { DemoNotice } from "@/components/common/DemoNotice";
import { cn } from "@/utils/cn";
import { usePrefs } from "@/contexts/PreferencesContext";
import { FontSizeControl, LanguageMenu } from "./PreferenceControls";
import { TopBarSearch } from "./GlobalSearch";
import { LogoMark } from "./Logo";

/*
 * Shared "portal chrome" for the student portal and the super admin:
 * a white sidebar (brand, grouped navigation with a tinted active item and an indigo marker) and a
 * white top bar (portal name and date on the left; preferences, notifications and the account on the right).
 *
 * On desktop the sidebar is a slim icon rail that opens while hovered; the pin button keeps it open
 * (and moves the page over). The choice is remembered on this device.
 * The brand block and the top bar share one height (64px), so their bottom borders line up.
 */

interface SidebarState {
  /** Icons only (the rail). */
  collapsed: boolean;
  /** Pinned open (desktop); null in the mobile drawer, which has no pin. */
  pinned: boolean | null;
  togglePin: () => void;
}
const SidebarContext = createContext<SidebarState>({ collapsed: false, pinned: null, togglePin: () => {} });
const useSidebar = () => useContext(SidebarContext);

/** Shown only while the sidebar is open (hidden on the icon rail). */
export function SidebarExpandedOnly({ children }: { children: ReactNode }) {
  return useSidebar().collapsed ? null : <>{children}</>;
}

/** A label that hides on the icon rail. */
export function SidebarLabel({ children }: { children: ReactNode }) {
  return useSidebar().collapsed ? <span className="sr-only">{children}</span> : <span className="truncate">{children}</span>;
}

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

/** Which single collapsible nav group is currently open (remembered per portal on this device, keyed by its first link). */
const groupKey = (g: NavGroup) => g.items[0]?.to ?? g.label;

/**
 * Grouped navigation with accordion behaviour: the Overview group stays visible at top, and among all
 * collapsible dropdown modules below it only one module is open at a time (opening another closes the previous).
 */
export function SidebarNav({ groups, onNavigate, label }: { groups: NavGroup[]; onNavigate?: () => void; label: string }) {
  const { collapsed } = useSidebar();
  const storageKey = `sidebar.openGroup.${label.toLowerCase()}`;
  const activeGroup = groups.slice(1).find((g) => g.items.some((n) => n.active));
  const activeKey = activeGroup ? groupKey(activeGroup) : null;

  // undefined = follow active route's module; string = single open module; null = all collapsible modules closed
  const [chosenKey, setChosenKey] = useState<string | null | undefined>(undefined);
  const prevActiveKey = useRef<string | null>(activeKey);

  // Read saved open module after mount so SSR and initial client render match.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved !== null) {
        setChosenKey(saved === "" ? null : saved);
      }
    } catch {
      /* storage unavailable: fall back to active route default */
    }
  }, [storageKey]);

  // When navigating directly to a page inside a collapsible module, switch the single open module to match it.
  useEffect(() => {
    if (prevActiveKey.current !== activeKey) {
      prevActiveKey.current = activeKey;
      if (activeKey) {
        setChosenKey(activeKey);
        try {
          localStorage.setItem(storageKey, activeKey);
        } catch {
          /* ignore storage failures */
        }
      }
    }
  }, [activeKey, storageKey]);

  const openGroupKey = chosenKey !== undefined ? chosenKey : activeKey;

  const flip = (key: string, isOpen: boolean) => {
    const next = isOpen ? null : key;
    setChosenKey(next);
    try {
      localStorage.setItem(storageKey, next ?? "");
    } catch {
      /* not remembered, still works for this visit */
    }
  };

  return (
    <nav
      className={cn("-mx-1 mt-1 flex-1 overflow-y-auto px-1 pb-3 pt-2", collapsed ? "no-scrollbar overflow-x-hidden" : "scrollbar-thin")}
      aria-label={label}
    >
      {groups.map((g, gi) => {
        const key = groupKey(g);
        const first = gi === 0;
        const open = first || key === openGroupKey;
        const panelId = `nav-group-${key.replace(/[^a-z0-9]+/gi, "-")}`;
        return (
        <div key={key} className={cn(first ? "" : collapsed ? "mt-3" : "mt-2")}>
          {collapsed ? (
            !first && <span className="mx-auto mb-2 block h-px w-6 bg-navy-100" aria-hidden />
          ) : first ? (
            g.label && <p className="mb-1.5 whitespace-nowrap px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-navy-500">{g.label}</p>
          ) : (
            <button
              type="button"
              onClick={() => flip(key, open)}
              aria-expanded={open}
              aria-controls={panelId}
              className="mb-1 flex h-8 w-full items-center justify-between gap-2 rounded-lg px-3 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-navy-500 transition-colors hover:bg-navy-50 hover:text-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60"
            >
              <span className="truncate whitespace-nowrap">{g.label}</span>
              <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 transition-transform duration-200", open && "rotate-180")} aria-hidden />
            </button>
          )}
          {/* On the icon rail every group's icons stay visible; open the menu to fold groups. */}
          {(open || collapsed) && (
          <ul id={panelId} className="space-y-0.5">
            {g.items.map((n) => (
              <li key={n.to}>
                <Link
                  href={n.to}
                  onClick={onNavigate}
                  title={collapsed ? n.label : undefined}
                  aria-current={n.active ? "page" : undefined}
                  className={cn(
                    "group relative flex h-10 items-center rounded-lg text-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
                    collapsed ? "mx-auto w-10 justify-center" : "gap-3 px-3",
                    // The clicked item turns active at once; only the hover tint fades.
                    n.active ? "font-semibold text-white" : "font-medium text-navy-600 transition-colors duration-150 hover:bg-navy-50 hover:text-navy-900",
                  )}
                >
                  {/* Brand navy pill on the active item (the same fill as the primary button); it simply appears on the clicked item (no sliding). */}
                  {n.active && (
                    <span
                      className="absolute inset-0 rounded-lg bg-accent-400 shadow-[0_1px_2px_rgba(16,24,40,0.14),inset_0_1px_0_rgba(255,255,255,0.08)]"
                    />
                  )}
                  <n.icon className={cn("relative h-[18px] w-[18px] shrink-0", n.active ? "text-white" : "text-navy-400 transition-colors group-hover:text-navy-700")} strokeWidth={n.active ? 2.2 : 1.9} />
                  <span className={collapsed ? "sr-only" : "relative truncate whitespace-nowrap"}>{n.label}</span>
                </Link>
              </li>
            ))}
          </ul>
          )}
        </div>
        );
      })}
    </nav>
  );
}

/** Brand block at the top of the sidebar: logo, two-tone name, optional subtitle, version and (desktop) the pin. */
export function SidebarBrand({ href, subtitle, version = "V2.0" }: { href: string; subtitle?: string; version?: string }) {
  const { collapsed, pinned, togglePin } = useSidebar();
  return (
    // 61px = the top bar (60px + its 1px bottom border), so the two lines meet in one straight line.
    <div className={cn("-mx-3 flex h-[61px] shrink-0 items-center gap-2.5 border-b border-navy-100", collapsed ? "justify-center px-0" : "px-4")}>
      <Link href={href} className={cn("flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60", !collapsed && "flex-1")} aria-label="SkillSphere home">
        <LogoMark className="h-10 w-10" />
        {!collapsed && (
          <span className="min-w-0 leading-tight">
            <span className="block truncate whitespace-nowrap font-display text-[16px] font-bold tracking-[-0.01em]">
              <span className="text-accent-400">Skill</span>
              <span className="text-accent-400">Sphere</span>
            </span>
            {subtitle && <span className="block truncate whitespace-nowrap text-[12px] font-medium text-navy-500">{subtitle}</span>}
          </span>
        )}
      </Link>
      {!collapsed &&
        (pinned === null ? (
          <span className="mr-8 shrink-0 rounded-md bg-navy-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-navy-500 ring-1 ring-inset ring-navy-100">{version}</span>
        ) : (
          <button
            type="button"
            onClick={togglePin}
            aria-pressed={pinned}
            aria-label={pinned ? "Unpin the menu" : "Pin the menu open"}
            title={pinned ? "Unpin: open the menu only on hover" : "Pin the menu open"}
            className={cn(
              "grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60",
              pinned ? "bg-royal-50 text-royal-700 ring-1 ring-inset ring-royal-100 hover:bg-royal-100" : "text-navy-400 hover:bg-navy-50 hover:text-navy-800",
            )}
          >
            {pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
          </button>
        ))}
    </div>
  );
}

/** Identity block under the brand: who is signed in to this portal. */
export function SidebarIdentity({ title, subtitle }: { title: string; subtitle: string }) {
  const { collapsed } = useSidebar();
  return (
    <div
      className={cn(
        "flex shrink-0 items-center gap-3",
        collapsed ? "justify-center border-b border-navy-100 py-3" : "mt-3 mb-1 rounded-xl border border-navy-100 bg-surface p-2.5",
      )}
    >
      <span
        className={cn(
          "grid h-8 w-8 shrink-0 place-items-center font-display text-[12px] font-bold",
          collapsed ? "rounded-full bg-navy-100 text-navy-800 ring-1 ring-inset ring-navy-200" : "rounded-lg bg-accent-400 text-white",
        )}
        title={collapsed ? title : undefined}
      >
        {title
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0])
          .join("")
          .toUpperCase()}
      </span>
      {!collapsed && (
        <div className="min-w-0">
          <p className="truncate whitespace-nowrap text-[13px] font-semibold text-navy-900">{title}</p>
          <p className="truncate whitespace-nowrap text-[11.5px] text-navy-500">{subtitle}</p>
        </div>
      )}
    </div>
  );
}

const SIDEBAR_BG = "bg-white border-r border-navy-100";
const PIN_KEY = "ss.sidebarPinned";
const RAIL = 72;
const OPEN = 260;

/** Desktop: an icon rail that opens on hover, or stays open when pinned. Mobile: a slide-in drawer. */
export function PortalFrame({ sidebar, header, children, drawer, setDrawer }: { sidebar: ReactNode; header: ReactNode; children: ReactNode; drawer: boolean; setDrawer: (o: boolean) => void }) {
  const pathname = usePathname();
  const [pinned, setPinned] = useState(false);
  const [hover, setHover] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    try {
      setPinned(localStorage.getItem(PIN_KEY) === "1");
    } catch {
      /* storage blocked: start unpinned */
    }
    return () => clearTimeout(leaveTimer.current);
  }, []);

  const togglePin = () =>
    setPinned((p) => {
      try {
        localStorage.setItem(PIN_KEY, p ? "0" : "1");
      } catch {
        /* storage blocked: the choice lasts this visit */
      }
      return !p;
    });

  const enter = useCallback(() => {
    clearTimeout(leaveTimer.current);
    leaveTimer.current = undefined;
    setHover(true);
  }, []);

  const leave = useCallback(() => {
    if (leaveTimer.current) return;
    leaveTimer.current = setTimeout(() => {
      leaveTimer.current = undefined;
      setHover(false);
    }, 120);
  }, []);

  const leaveNow = useCallback(() => {
    clearTimeout(leaveTimer.current);
    leaveTimer.current = undefined;
    setHover(false);
  }, []);

  // Reset transient hover state on route transitions (e.g. login / onboarding -> dashboard) unless genuinely hovered.
  useEffect(() => {
    if (!asideRef.current?.matches(":hover")) leaveNow();
  }, [pathname, leaveNow]);

  // Self-heal if Chromium misses mouseleave (fast edge exit, tab switch, touch tap, modal overlay).
  useEffect(() => {
    if (!hover || pinned) return;
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = asideRef.current;
      if (!el || el.contains(e.target as Node)) return;
      const r = el.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        leave();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!asideRef.current?.contains(e.target as Node)) leaveNow();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") leaveNow();
    };
    const onVisibility = () => {
      if (document.hidden) leaveNow();
    };
    document.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("blur", leaveNow);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("blur", leaveNow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hover, pinned, leave, leaveNow]);

  const open = pinned || hover;

  return (
    <div className={cn("min-h-screen transition-[padding] duration-200 print:pl-0", pinned ? "lg:pl-[260px]" : "lg:pl-[72px]")}>
      <SidebarContext.Provider value={{ collapsed: !open, pinned, togglePin }}>
        <aside
          ref={asideRef}
          onPointerEnter={(e) => {
            if (e.pointerType !== "touch") enter();
          }}
          onPointerLeave={(e) => {
            if (e.pointerType !== "touch") leave();
          }}
          onFocus={(e) => {
            // Only expand for keyboard Tab focus (:focus-visible), never clicks or route-change focus restoration.
            if (!pinned && e.target instanceof Element && e.target.matches(":focus-visible")) enter();
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null) && !asideRef.current?.matches(":hover")) {
              leave();
            }
          }}
          style={{ width: open ? OPEN : RAIL }}
          className={cn(
            "fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden px-3 pb-4 transition-[width,box-shadow] duration-200 ease-out lg:flex print:!hidden",
            SIDEBAR_BG,
            open && !pinned && "shadow-[16px_0_40px_-20px_rgba(16,24,40,0.28)]",
          )}
        >
          {sidebar}
        </aside>
      </SidebarContext.Provider>
      <AnimatePresence>
        {drawer && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div className="absolute inset-0 bg-navy-950/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "spring", stiffness: 380, damping: 38 }} className={cn("absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col px-3 pb-4 shadow-2xl", SIDEBAR_BG)}>
              <button onClick={() => setDrawer(false)} className="absolute right-3 top-4 z-10 grid h-8 w-8 place-items-center rounded-lg text-navy-500 hover:bg-navy-50 hover:text-navy-900" aria-label="Close menu">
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
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date());
}

/** Thin vertical divider between groups of top-bar controls. */
function BarDivider({ className }: { className?: string }) {
  return <span className={cn("h-6 w-px bg-navy-100", className)} aria-hidden />;
}

/** Top bar: menu button (mobile), today's date, preferences, extras and the account menu. */
export function TopBar({ section, page, onMenu, right }: { section?: string; page: string; onMenu: () => void; right?: ReactNode }) {
  const { t, locale } = usePrefs();
  const [date, setDate] = useState("");
  useEffect(() => setDate(today(locale)), [locale]); // client only (avoids a server/client date mismatch)
  return (
    <header className="sticky top-0 z-30 border-b border-navy-100 bg-white/85 backdrop-blur-xl backdrop-saturate-150">
      {/* Same side padding as the page (main: px-2.5 / sm:px-5 / lg:px-6), so the menu icon and the avatar
          line up with the cards below. The menu button and the avatar button pull back their own inner space. */}
      <div className="flex h-14 items-center justify-between gap-1.5 px-2 sm:h-[60px] sm:gap-3 sm:px-5 lg:px-6">
        <div className="flex shrink-0 items-center gap-1.5 sm:min-w-0 sm:gap-3">
          <button onClick={onMenu} className="-ml-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-navy-600 hover:bg-navy-50 hover:text-navy-900 sm:-ml-2.5 sm:h-9 sm:w-9 lg:hidden" aria-label={t("nav.openMenu")}>
            <Menu className="h-5 w-5" />
          </button>
          <div className={cn("min-w-0 leading-tight", !section && "hidden lg:block")}>
            {section && <p className="truncate text-[14px] font-semibold text-navy-900">{section}</p>}
            {date && <p className={cn("hidden truncate lg:block", section ? "text-[12px] text-navy-500" : "text-[13px] font-medium text-navy-600")}>{date}</p>}
            <span className="sr-only">{page}</span>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1 sm:gap-2.5 max-md:[&>:last-child]:-mr-1">
          <TopBarSearch />
          <DemoNotice compact className="hidden sm:inline-flex" />
          <FontSizeControl />
          <LanguageMenu />
          <BarDivider className="mx-1 hidden sm:block" />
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
  idBadge,
  role,
  entries,
  dark = false,
}: {
  name: string;
  email?: string;
  idBadge?: string;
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
  const item = "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors";
  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex items-center gap-2.5 rounded-xl p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60 md:pr-2.5",
          dark ? "text-white hover:bg-white/10" : "text-navy-900 hover:bg-navy-50",
          open && (dark ? "bg-white/10" : "bg-navy-50"),
        )}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Profile menu"
      >
        <Avatar name={name} size="sm" />
        <span className="hidden text-left leading-tight md:block">
          {/* The student ID stays in the opened menu, not on the button. */}
          <span className={cn("block max-w-[160px] truncate text-[13.5px] font-semibold", dark ? "text-white" : "text-navy-900")}>{name}</span>
          <span className={cn("block text-[11.5px]", dark ? "text-navy-200" : "text-navy-500")}>{role}</span>
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -4, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }} transition={{ duration: 0.14 }} className="absolute right-0 z-40 mt-2 w-64 origin-top-right overflow-hidden rounded-xl border border-navy-100 bg-white shadow-lift">
            <div className="flex items-center gap-3 border-b border-navy-100 px-3.5 py-3">
              <Avatar name={name} size="sm" />
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-[13.5px] font-semibold text-navy-900">
                  <span className="truncate">{name}</span>
                  {idBadge && (
                    <span translate="no" className="shrink-0 font-mono text-[10.5px] font-medium text-navy-400">
                      ({idBadge})
                    </span>
                  )}
                </p>
                {email && <p className="truncate text-[12px] text-navy-500">{email}</p>}
              </div>
            </div>
            <div className="p-1.5">
              {entries.map((e) => (
                <Fragment key={e.label}>
                  {/* Destructive actions (sign out) sit below a divider. */}
                  {e.danger && <div className="-mx-1.5 my-1.5 h-px bg-navy-100" role="separator" />}
                  {e.href ? (
                    <Link role="menuitem" href={e.href} onClick={() => setOpen(false)} className={cn(item, "text-navy-700 hover:bg-navy-50 hover:text-navy-900")}>
                      <e.icon className="h-4 w-4 text-navy-400" /> {e.label}
                    </Link>
                  ) : (
                    <button
                      role="menuitem"
                      onClick={() => {
                        setOpen(false);
                        e.onSelect?.();
                      }}
                      className={cn(item, e.danger ? "text-danger-600 hover:bg-danger-50" : "text-navy-700 hover:bg-navy-50 hover:text-navy-900")}
                    >
                      <e.icon className={cn("h-4 w-4", e.danger ? "text-danger-500" : "text-navy-400")} /> {e.label}
                    </button>
                  )}
                </Fragment>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
  );
}
