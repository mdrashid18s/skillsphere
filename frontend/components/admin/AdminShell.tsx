"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Activity, Award, BarChart3, ClipboardList, Footprints, HeartPulse, History, TicketPercent, BookOpenText, ClipboardCheck, CreditCard, FileQuestion, Flag, FolderTree, GraduationCap, Inbox, Layers, IndianRupee, KeyRound, ListChecks, LayoutDashboard, Lock, LogOut, PieChart, ScrollText, ShieldCheck, Timer, Upload, UserCog, UserRound, Users } from "lucide-react";
import { RequireAuth } from "@/components/common/RequireAuth";
import { AccountMenu, PortalFrame, SidebarBrand, SidebarLabel, SidebarNav, TopBar, type MenuEntry, type NavGroup } from "@/components/common/PortalChrome";
import { useAuth } from "@/contexts/AuthContext";
import { can, type Permission } from "@/utils/rbac";
import { usePrefs } from "@/contexts/PreferencesContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import type { MessageKey } from "@/utils/i18n";

/*
 * /super-admin… — the super admin runs everything: students, results, subscriptions, content
 * and engine settings. Items are shown only if the signed-in role has the permission (backend enforces the same).
 */
/** `also`: more path prefixes that light this link up; `unless`: hidden when the user has that permission. */
type Item = { path: string; label: MessageKey; icon: typeof Users; perm: Permission; exact?: boolean; also?: string[]; unless?: Permission };
type Group = { label: MessageKey; items: Item[] };

// Daily work first (students, payments, content, tests), then logs, then the set-once settings.
// The reviewer's module stays at the very bottom.
const NAV: Group[] = [
  {
    label: "nav.group.overview",
    items: [{ path: "", label: "nav.dashboard", icon: BarChart3, perm: "dashboard", exact: true }],
  },
  {
    // The students themselves: who they are, their results and their messages.
    label: "nav.group.studentManagement",
    items: [
      { path: "/students", label: "nav.students", icon: Users, perm: "students" },
      { path: "/results", label: "nav.results", icon: ClipboardCheck, perm: "results" },
      { path: "/messages", label: "nav.messages", icon: Inbox, perm: "messages" },
    ],
  },
  {
    // Plan requests waiting for approval come first; reports and set-up after.
    label: "nav.group.payments",
    items: [
      { path: "/subscriptions", label: "nav.subscriptions", icon: CreditCard, perm: "subscriptions" },
      { path: "/revenue", label: "nav.revenue", icon: IndianRupee, perm: "revenue" },
      { path: "/plans", label: "nav.plans", icon: Layers, perm: "plans" },
      { path: "/coupons", label: "nav.coupons", icon: TicketPercent, perm: "coupons" },
    ],
  },
  {
    // What is taught: classes / exams with their subjects, notes and how complete each course is.
    label: "nav.group.courses",
    items: [
      { path: "/courses", label: "nav.allCourses", icon: GraduationCap, perm: "courses" },
      { path: "/catalog", label: "nav.catalog", icon: FolderTree, perm: "catalog" },
      { path: "/notes", label: "nav.notes", icon: BookOpenText, perm: "notes" },
      { path: "/content", label: "nav.content", icon: HeartPulse, perm: "content_health" },
    ],
  },
  {
    label: "nav.group.testManagement",
    items: [{ path: "/tests", label: "nav.manageTests", icon: ClipboardList, perm: "tests" }],
  },
  {
    // Everything about questions: the overview, the full list (with add / edit and Bulk Import, which
    // has no link of its own) and the ones students reported.
    label: "nav.group.questionManagement",
    items: [
      { path: "/questions", label: "nav.questionSummary", icon: PieChart, perm: "questions", exact: true },
      { path: "/questions/all", label: "nav.manageQuestions", icon: FileQuestion, perm: "questions", also: ["/questions/", "/import"] },
      // Only for a member who may import but can't open the question list (so the page stays reachable).
      { path: "/import", label: "nav.import", icon: Upload, perm: "import", unless: "questions" },
      { path: "/reports", label: "nav.reports", icon: Flag, perm: "reports" },
    ],
  },
  {
    label: "nav.group.logs",
    items: [
      { path: "/test-logs", label: "nav.testLogs", icon: ScrollText, perm: "test_logs" },
      { path: "/activity", label: "nav.activity", icon: Footprints, perm: "activity" },
      { path: "/review-log", label: "nav.reviewLog", icon: History, perm: "review_log" },
    ],
  },
  {
    // Set once, changed rarely: test rules, the adaptive engine, points & badges, and who is on the team.
    label: "nav.group.settings",
    items: [
      { path: "/test-settings", label: "nav.testSettings", icon: Timer, perm: "test_settings" },
      { path: "/adaptive", label: "nav.adaptive", icon: Activity, perm: "adaptive" },
      { path: "/badges", label: "nav.badges", icon: Award, perm: "badges" },
      { path: "/question-types", label: "nav.questionTypes", icon: ListChecks, perm: "question_types" },
      { path: "/team", label: "nav.team", icon: UserCog, perm: "team" },
    ],
  },
  {
    // The reviewer's own module, at the bottom: their dashboard, then the questions waiting for review.
    label: "nav.group.review",
    items: [
      { path: "/review-dashboard", label: "nav.reviewDashboard", icon: LayoutDashboard, perm: "review_dashboard" },
      { path: "/review", label: "nav.review", icon: ShieldCheck, perm: "review", exact: true },
    ],
  },
];

/** The first admin page this member may open (their landing page when the Dashboard isn't theirs). */
export function firstAdminPath(user: Parameters<typeof can>[0]): string | null {
  const item = NAV.flatMap((g) => g.items).find((n) => can(user, n.perm));
  return item ? `/super-admin${item.path}` : null;
}

/** Guards a page by permission (UI only — backend enforces the same rules). */
export function RequirePermission({ perm, children }: { perm: Permission; children: ReactNode }) {
  const { user } = useAuth();
  if (!can(user, perm))
    return (
      <div className="rounded-2xl border border-navy-100 bg-white p-10 text-center shadow-card">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl icon-chip">
          <Lock className="h-5 w-5" />
        </span>
        <p className="mt-4 font-semibold text-navy-900">You don’t have access to this section</p>
        <p className="mt-1 text-sm text-navy-500">The super admin hasn’t given you access to it. Ask them if you need it.</p>
      </div>
    );
  return <>{children}</>;
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { user, signout } = useAuth();
  const { t } = usePrefs();
  const confirm = useConfirm();
  const router = useRouter();
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setDrawer(false), [pathname]);

  const base = "/super-admin";
  const grouped: NavGroup[] = NAV.map((g) => ({
    label: t(g.label),
    items: g.items
      .filter((n) => can(user, n.perm) && !(n.unless && can(user, n.unless)))
      .map((n) => {
        const to = `${base}${n.path}`;
        const active = (n.exact ? pathname === to : pathname.startsWith(to)) || !!n.also?.some((p) => pathname.startsWith(`${base}${p}`));
        return { to, label: t(n.label), icon: n.icon, active };
      }),
  })).filter((g) => g.items.length);
  // Only a few links (e.g. a reviewer's Review Dashboard and Review Questions): a plain list, no modules or headings.
  const linkCount = grouped.reduce((n, g) => n + g.items.length, 0);
  const groups: NavGroup[] = user?.role !== "super_admin" && linkCount <= 3 ? [{ label: "", items: grouped.flatMap((g) => g.items) }] : grouped;
  const page = groups.flatMap((g) => g.items).find((i) => i.active)?.label ?? t("section.admin");
  // Built-in roles in the chosen language; a role the super admin added shows its own name.
  const roleLabel = user?.role === "content_manager" ? t("role.content_manager") : user?.role === "reviewer" ? t("role.reviewer") : user?.role === "super_admin" ? t("role.super_admin") : (user?.roleName ?? t("section.admin"));

  const signOut = async () => {
    const ok = await confirm({ title: t("confirm.signOut.title"), message: t("confirm.signOut.body"), confirmLabel: t("confirm.signOut.ok"), tone: "danger", icon: "signout" });
    if (!ok) return;
    await signout();
    router.replace("/signin");
  };
  const entries: MenuEntry[] = [
    { label: t("nav.myProfile"), icon: UserRound, href: `${base}/profile` },
    { label: t("nav.changePassword"), icon: KeyRound, href: `${base}/account` },
    { label: t("nav.signOut"), icon: LogOut, danger: true, onSelect: () => void signOut() },
  ];

  const sidebar = (
    <>
      <SidebarBrand href={base} />
      <div className="flex min-h-0 flex-1 flex-col">
        <SidebarNav groups={groups} label="Admin" onNavigate={() => setDrawer(false)} />
      </div>
      <div className="-mx-3 mt-3 border-t border-navy-100 px-3 pt-3">
        <button onClick={() => void signOut()} title={t("nav.signOut")} className="flex h-10 w-full items-center justify-center gap-3 whitespace-nowrap rounded-lg text-[14px] font-medium text-navy-600 transition-colors hover:bg-danger-50 hover:text-danger-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-danger-500/50 [&:has(.truncate)]:justify-start [&:has(.truncate)]:px-3">
          <LogOut className="h-[18px] w-[18px] shrink-0" /> <SidebarLabel>{t("nav.signOut")}</SidebarLabel>
        </button>
      </div>
    </>
  );

  return (
    <RequireAuth roles={["super_admin", "content_manager", "reviewer"]} fallback="/dashboard">
      <PortalFrame
        drawer={drawer}
        setDrawer={setDrawer}
        sidebar={sidebar}
        header={<TopBar page={page} onMenu={() => setDrawer(true)} right={user && <AccountMenu name={user.name} email={user.email} role={roleLabel} entries={entries} />} />}
      >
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