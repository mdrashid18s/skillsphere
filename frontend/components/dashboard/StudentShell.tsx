"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowRight, Award, BarChart3, BookmarkCheck, BookOpenText, ClipboardList, Crown, LayoutDashboard, LogOut, PlayCircle, RotateCcw, Settings, ShieldCheck, Timer, Trophy, UserRound } from "lucide-react";
import { RequireAuth } from "@/components/common/RequireAuth";
import { ButtonLink } from "@/components/common/Button";
import { AccountMenu, PortalFrame, SidebarBrand, SidebarNav, TopBar, type MenuEntry, type NavGroup } from "@/components/common/PortalChrome";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { usePrefs } from "@/contexts/PreferencesContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { PlanSidebarCard } from "@/components/subscription/PlanSidebarCard";
import { NotificationBell } from "@/components/common/NotificationBell";
import { testService } from "@/services/test.service";
import type { TestAttempt } from "@/types/test";
import type { MessageKey } from "@/utils/i18n";

const GROUPS: { label: MessageKey; items: { path: string; label: MessageKey; icon: typeof Award; exact?: boolean }[] }[] = [
  {
    label: "nav.group.learning",
    items: [
      { path: "/dashboard", label: "nav.overview", icon: LayoutDashboard, exact: true },
      { path: "/test/start", label: "nav.startTest", icon: PlayCircle },
      { path: "/dashboard/tests", label: "nav.myTests", icon: ClipboardList },
      { path: "/notes", label: "nav.notes", icon: BookOpenText },
      { path: "/mistakes", label: "nav.mistakes", icon: RotateCcw },
      { path: "/bookmarks", label: "nav.bookmarks", icon: BookmarkCheck },
    ],
  },
  {
    label: "nav.group.progress",
    items: [
      { path: "/dashboard/performance", label: "nav.performance", icon: BarChart3 },
      { path: "/skill-score", label: "nav.skillScore", icon: Award },
      { path: "/leaderboard", label: "nav.leaderboard", icon: Trophy },
    ],
  },
  {
    label: "nav.group.account",
    items: [
      { path: "/subscription", label: "nav.myPlan", icon: Crown },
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
    <div className="border-b border-accent-200 bg-accent-50">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <span className="flex items-center gap-2 text-navy-800">
          <span className="grid h-7 w-7 place-items-center rounded-lg icon-chip">
            <Timer className="h-4 w-4" />
          </span>
          Test in progress: <span className="font-semibold">{active.title}</span>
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

  // Choosing a class or entrance exam is mandatory: students without one go back to onboarding.
  const needsOnboarding = status === "authenticated" && user?.role === "student" && !!profile && !profile.currentClass && !profile.targetExam;
  useEffect(() => {
    if (needsOnboarding) router.replace(href("/onboarding"));
  }, [needsOnboarding, router, href]);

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
      <SidebarBrand href={href("/dashboard")} subtitle={t("section.student")} />
      <div className="flex min-h-0 flex-1 flex-col">
        <SidebarNav groups={groups} label="Student" onNavigate={() => setDrawer(false)} />
      </div>
      <PlanSidebarCard />
    </>
  );

  if (needsOnboarding) return null;

  return (
    <RequireAuth>
      <PortalFrame
        drawer={drawer}
        setDrawer={setDrawer}
        sidebar={sidebar}
        header={
          <TopBar
            section={t("section.student")}
            page={page}
            onMenu={() => setDrawer(true)}
            right={
              user && (
                <>
                  <NotificationBell />
                  <AccountMenu name={user.name} email={user.email} role={t("role.student")} entries={entries} />
                </>
              )
            }
          />
        }
      >
        <ActiveTestBanner />
        <main id="main" className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </PortalFrame>
    </RequireAuth>
  );
}

/** Page title block used by every portal page (student, school admin, super admin). */
export function PageHeader({ title, description, action, eyebrow }: { title: string; description?: ReactNode; action?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-accent-600">{eyebrow}</p>}
        <h1 className="text-[22px] font-bold tracking-tight text-navy-900 sm:text-[26px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-[15px] text-navy-500">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}
