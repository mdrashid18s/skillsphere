"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { usePathname } from "@/hooks/usePathname";

import { refreshMyBadge } from "@/services/badgeStore";
import { Award, BarChart3, ClipboardList, Crown, FileClock, Flame, LayoutDashboard, LogOut, Megaphone, MessagesSquare, PlayCircle, Settings, ShieldCheck, Target, Trophy, UserRound } from "lucide-react";
import { RequireAuth } from "@/components/common/RequireAuth";
import { FitLine } from "@/components/common/FitLine";
import { AccountMenu, PortalFrame, SidebarBrand, SidebarExpandedOnly, SidebarNav, TopBar, type MenuEntry, type NavGroup } from "@/components/common/PortalChrome";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { usePrefs } from "@/contexts/PreferencesContext";
import { formatStudentId } from "@/utils/format";
import { useConfirm } from "@/contexts/ConfirmContext";
import { PlanSidebarCard } from "@/components/subscription/PlanSidebarCard";
import { NotificationBell } from "@/components/common/NotificationBell";
import { CartButton } from "@/components/subscription/CartButton";
import type { MessageKey } from "@/utils/i18n";
import { FullPageLoader } from "@/components/common/Feedback";
import { openSection } from "@/services/handoff.service";
import { currentSection, hasCourseFor, SECTION_NAME, SECTION_SITES, sectionForProfile, useSection } from "@/utils/section";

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
      // Take a test, then the tests already taken; past papers after.
      { path: "/test/start", label: "nav.startTest", icon: PlayCircle },
      { path: "/dashboard/tests", label: "nav.myTests", icon: ClipboardList },
      { path: "/pyq", label: "nav.pyq", icon: FileClock },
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
      { path: "/announcements", label: "nav.announcements", icon: Megaphone },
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
  // On the Classes site it must be a class, on the Entrance site an exam (utils/section.ts).
  const section = useSection();
  const isStudent = status === "authenticated" && user?.role === "student" && !!profile;
  const needsOnboarding = isStudent && (section ? !hasCourseFor(section, profile) : !profile?.currentClass && !profile?.targetExam);
  const onOnboarding = pathname === href("/onboarding") || pathname.startsWith(`${href("/onboarding")}/`);
  useEffect(() => {
    if (needsOnboarding && !onOnboarding) router.replace(href("/onboarding"));
  }, [needsOnboarding, onOnboarding, router, href]);

  // The main site is only the way in when the Classes / Entrance sites are set up: a student's pages
  // open on their own site (the one they signed up on or switched to), still signed in. Onboarding
  // stays here until a course is chosen.
  const ownSite = SECTION_SITES && isStudent && currentSection() === null && !onOnboarding ? sectionForProfile(profile) : null;
  useEffect(() => {
    if (ownSite) void openSection(ownSite, `${window.location.pathname}${window.location.search}`);
  }, [ownSite]);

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
    ...(user && user.role !== "student" ? [{ label: t("nav.adminPanel"), icon: ShieldCheck, href: "/dashboard" }] : []),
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
  if (ownSite) return <FullPageLoader label={`Opening ${SECTION_NAME[ownSite]}…`} />;

  return (
    // The student panel is for students only; an admin who opens it is sent to the admin panel.
    <RequireAuth roles={["student"]} fallback="/dashboard">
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
                  <AccountMenu name={user.name} idBadge={user.role === "student" ? formatStudentId(user.code) : undefined} email={user.role === "student" ? undefined : user.email} role={t("role.student")} entries={entries} />
                </>
              )
            }
          />
        }
      >
        <main id="main" className="flex min-h-[calc(100vh-3.5rem)] sm:min-h-[calc(100vh-60px)] flex-col justify-between w-full px-2.5 pb-5 pt-1.5 sm:px-5 sm:pt-3 lg:px-6">
          <div>{children}</div>
          <footer className="mt-7 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-navy-100 pt-4 text-center text-xs text-navy-500">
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
    <div className="mb-2.5 flex flex-wrap items-start justify-between gap-x-3 gap-y-2 sm:mb-3.5 sm:items-end">
      <div className="min-w-0 flex-1 basis-32">
        <h1 className="text-xl font-bold tracking-tight text-navy-900 sm:text-[23px]">{title}</h1>
        {/* Lighter than the title, so the eye goes to the title first. */}
        {/* One line on every page; when it does not fit it gets shorter at a natural break (not "…"). */}
        {typeof description === "string" ? (
          <FitLine text={description} className="mt-0.5 text-[13px] text-navy-400 sm:text-[13.5px]" />
        ) : (
          description && <p className="mt-0.5 truncate text-[13px] text-navy-400 sm:text-[13.5px]">{description}</p>
        )}
      </div>
      {action && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}
