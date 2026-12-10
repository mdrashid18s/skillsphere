"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { refreshMyBadge } from "@/services/badgeStore";
import { ArrowRight, Award, BarChart3, BookOpenText, ClipboardList, Crown, FileClock, Flame, LayoutDashboard, LogOut, MessagesSquare, PlayCircle, Settings, ShieldCheck, Target, Timer, Trophy, UserRound } from "lucide-react";
import { RequireAuth } from "@/components/common/RequireAuth";
import { ButtonLink } from "@/components/common/Button";
import { AccountMenu, PortalFrame, SidebarBrand, SidebarExpandedOnly, SidebarNav, TopBar, type MenuEntry, type NavGroup } from "@/components/common/PortalChrome";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { usePrefs } from "@/contexts/PreferencesContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { PlanSidebarCard } from "@/components/subscription/PlanSidebarCard";
import { NotificationBell } from "@/components/common/NotificationBell";
import { CartButton } from "@/components/subscription/CartButton";
import { testService } from "@/services/test.service";
import type { TestAttempt } from "@/types/test";
import type { MessageKey } from "@/utils/i18n";

const GROUPS: { label: MessageKey; items: { path: string; label: MessageKey; icon: typeof Award; exact?: boolean }[] }[] = [
  {
    label: "nav.group.overview",
    items: [
      { path: "/dashboard", label: "nav.overview", icon: LayoutDashboard, exact: true },
    ],
  },
  {
    label: "nav.group.learning",
    items: [
      // Take a test, then the tests already taken; study material after.
      { path: "/test/start", label: "nav.startTest", icon: PlayCircle },
      { path: "/dashboard/tests", label: "nav.myTests", icon: ClipboardList },
      { path: "/pyq", label: "nav.pyq", icon: FileClock },
      { path: "/notes", label: "nav.notes", icon: BookOpenText },
    ],
  },
  {
    label: "nav.group.progress",
    items: [
      { path: "/dashboard/performance", label: "nav.performance", icon: BarChart3 },
      { path: "/dashboard/topic-mastery", label: "nav.topicMastery", icon: Target },
      { path: "/streak", label: "nav.streak", icon: Flame },
    ],
  },
  {
    label: "nav.group.achievements",
    items: [
      { path: "/leaderboard", label: "nav.leaderboard", icon: Trophy },
      { path: "/badges", label: "nav.myBadges", icon: Award },
    ],
  },
  {
    label: "nav.group.account",
    items: [
      { path: "/subscription", label: "nav.myPlan", icon: Crown },
      { path: "/messages", label: "nav.messages", icon: MessagesSquare },
      { path: "/profile", label: "nav.myProfile", icon: UserRound },
      { path: "/dashboard/settings", label: "nav.settings", icon: Settings },
    ],
  },
];

/** Page names for pages that are not in the menu. */
function pageNameFor(pathname: string, base: string): MessageKey | null {
  const p = pathname.slice(base.length) || "/";
  if (p.startsWith("/results/") && p.endsWith("/analysis")) return "page.analysis";
  if (p.startsWith("/results/")) return "page.testResult";
  return null;
}

function ActiveTestBanner() {
  const [active, setActive] = useState<TestAttempt | null>(null);
  const { href } = useSite();
  const pathname = usePathname();
  useEffect(() => {
    testService.active().then(setActive).catch(() => setActive(null));
  }, [pathname]);
  if (!active) return null;
  return (
    <div className="border-b border-royal-100 bg-royal-50">
      <div className="flex w-full flex-col gap-2 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <span className="flex min-w-0 items-center gap-2.5 text-navy-700">
          <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white text-royal-700 ring-1 ring-inset ring-royal-100">
            <Timer className="h-4 w-4" />
          </span>
          <span className="truncate">
            Test in progress: <span className="font-semibold text-navy-900">{active.title}</span>
          </span>
        </span>
        <ButtonLink href={href(`/test/${active.id}`)} size="sm" rightIcon={<ArrowRight className="h-3.5 w-3.5" />}>
          Resume test
        </ButtonLink>
      </div>
    </div>
  );
}

/** Whether a menu item is the current page. */
function isActive(to: string, pathname: string, exact?: boolean): boolean {
  return exact ? pathname === to : pathname.startsWith(to);
}

export function StudentShell({ children }: { children: ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const { href } = useSite();
  const { status, user, profile, signout } = useAuth();
  const { t } = usePrefs();
  const confirm = useConfirm();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => setDrawer(false), [pathname]);

  // Start loading the badge first, before the page's own requests (the local API answers one at a time),
  // so the badge on the dashboard / profile is ready by the time they need it.
  useEffect(() => {
    if (status === "authenticated" && user?.role === "student") void refreshMyBadge(String(user.id));
  }, [status, user?.id, user?.role]);

  // Choosing a class or entrance exam is mandatory: students without one go back to onboarding.
  const needsOnboarding = status === "authenticated" && user?.role === "student" && !!profile && !profile.currentClass && !profile.targetExam;
  const onOnboarding = pathname === href("/onboarding") || pathname.startsWith(`${href("/onboarding")}/`);
  useEffect(() => {
    if (needsOnboarding && !onOnboarding) router.replace(href("/onboarding"));
  }, [needsOnboarding, onOnboarding, router, href]);

  const groups: NavGroup[] = GROUPS.map((g) => ({
    label: t(g.label),
    items: g.items.map((n) => {
      const to = href(n.path);
      const active = isActive(to, pathname, n.exact) || (n.path === "/dashboard/tests" && pathname.startsWith(href("/results")));
      return { to, label: t(n.label), icon: n.icon, active };
    }),
  }));
  const current = groups.flatMap((g) => g.items).find((i) => i.active);
  const named = pageNameFor(pathname, href(""));
  const page = named ? t(named) : current?.label ?? t("section.student");

  const signOut = async () => {
    const ok = await confirm({ title: t("confirm.signOut.title"), message: t("confirm.signOut.body"), confirmLabel: t("confirm.signOut.ok"), tone: "danger", icon: "signout" });
    if (!ok) return;
    await signout();
    router.replace(href("/signin"));
  };

  const entries: MenuEntry[] = [
    { label: t("nav.myProfile"), icon: UserRound, href: href("/profile") },
    { label: t("nav.settings"), icon: Settings, href: href("/dashboard/settings") },
    ...(user && user.role !== "student" ? [{ label: t("nav.adminPanel"), icon: ShieldCheck, href: "/super-admin" }] : []),
    { label: t("nav.signOut"), icon: LogOut, danger: true, onSelect: () => void signOut() },
  ];

  const sidebar = (
    <>
      <SidebarBrand href={href("/dashboard")} />
      <div className="flex min-h-0 flex-1 flex-col">
        <SidebarNav groups={groups} label="Student" onNavigate={() => setDrawer(false)} />
      </div>
      <SidebarExpandedOnly>
        <PlanSidebarCard />
      </SidebarExpandedOnly>
    </>
  );

  if (needsOnboarding && !onOnboarding) return null;

  return (
    // The student panel is for students only; an admin who opens it is sent to the admin panel.
    <RequireAuth roles={["student"]} fallback="/super-admin">
      <PortalFrame
        drawer={drawer}
        setDrawer={setDrawer}
        sidebar={sidebar}
        header={
          <TopBar
            page={page}
            onMenu={() => setDrawer(true)}
            right={
              user && (
                <>
                  <CartButton />
                  <NotificationBell />
                  <AccountMenu name={user.name} email={user.email} role={t("role.student")} entries={entries} />
                </>
              )
            }
          />
        }
      >
        <ActiveTestBanner />
        <main id="main" className="flex min-h-[calc(100vh-4rem)] flex-col justify-between w-full px-4 pb-8 pt-4 sm:px-6 sm:pt-5 lg:px-8">
          <div>{children}</div>
          <footer className="mt-12 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-navy-100 pt-6 text-center text-xs text-navy-500">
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
          </footer>
        </main>
      </PortalFrame>
    </RequireAuth>
  );
}

/**
 * Page title block used by every portal page (student and super admin):
 * one heading for the page and, under it, one line saying what the page holds.
 */
export function PageHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[22px] font-bold tracking-tight text-navy-900 sm:text-[26px]">{title}</h1>
        {/* Lighter than the title, so the eye goes to the title first. */}
        {description && <p className="mt-1 break-words text-[14.5px] text-navy-400">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}
