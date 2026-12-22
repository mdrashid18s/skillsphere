"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { usePathname } from "@/hooks/usePathname";

import { Activity, Award, FileCheck2, ClipboardList, Footprints, HeartPulse, History, TicketPercent, ClipboardCheck, CreditCard, FileQuestion, Flag, FolderTree, GraduationCap, Inbox, Layers, IndianRupee, KeyRound, ListChecks, LayoutDashboard, Lock, LogOut, Mail, Megaphone, PieChart, ScrollText, ShieldCheck, Timer, Upload, UserCog, UserRound, Users } from "lucide-react";
import { RequireAuth } from "@/components/common/RequireAuth";
import { AccountMenu, PortalFrame, SidebarBrand, SidebarLabel, SidebarNav, TopBar, type MenuEntry, type NavGroup } from "@/components/common/PortalChrome";
import { AdminAlertsBell } from "@/components/admin/AdminAlertsBell";
import { useAuth } from "@/contexts/AuthContext";
import { can, type Permission } from "@/utils/rbac";
import { usePrefs } from "@/contexts/PreferencesContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import type { MessageKey } from "@/utils/i18n";

/*
 * /dashboard… — the super admin runs everything: students, results, subscriptions, content
 * and engine settings. Items are shown only if the signed-in role has the permission (backend enforces the same).
 */
/** `also`: more path prefixes that light this link up; `unless`: hidden when the user has that permission. */
// home: for a member without the Dashboard this page is their Dashboard, at /dashboard itself.
type Item = { path: string; label: MessageKey; icon: typeof Users; perm: Permission; exact?: boolean; also?: string[]; unless?: Permission; home?: boolean };

/** Where a link points for this user: a `home` page sits at /dashboard for a member without the Dashboard. */
function itemPath(n: Item, user: Parameters<typeof can>[0]): string {
  return n.home && !can(user, "dashboard") ? "" : n.path;
}
type Group = { label?: MessageKey; items: Item[] };

// Daily work first (students, payments, content, tests), then logs, then the set-once settings.
// The reviewer's module stays at the very bottom.
const NAV: Group[] = [
  {
    items: [{ path: "", label: "nav.dashboard", icon: LayoutDashboard, perm: "dashboard", exact: true }],
  },
  {
    // The students themselves: who they are, their results, their messages and announcements to them.
    label: "nav.group.studentManagement",
    items: [
      { path: "/students", label: "nav.students", icon: Users, perm: "students" },
      { path: "/results", label: "nav.results", icon: ClipboardCheck, perm: "results" },
      { path: "/messages", label: "nav.messages", icon: Inbox, perm: "messages" },
      { path: "/announcements", label: "nav.announcements", icon: Megaphone, perm: "announcements" },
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
    // What is taught: classes / exams with their subjects and how complete each course is.
    label: "nav.group.courses",
    items: [
      { path: "/courses", label: "nav.allCourses", icon: GraduationCap, perm: "courses" },
      { path: "/catalog", label: "nav.catalog", icon: FolderTree, perm: "catalog" },
      { path: "/content", label: "nav.content", icon: HeartPulse, perm: "content_health" },
    ],
  },
  {
    label: "nav.group.testManagement",
    items: [
      { path: "/tests", label: "nav.manageTests", icon: ClipboardList, perm: "tests" },
      { path: "/tests-taken", label: "nav.testsTaken", icon: ClipboardCheck, perm: "test_logs" },
      // Each finished test's result (marks, answers, solutions) opens here, from any list.
      { path: "/test-results", label: "nav.testResults", icon: FileCheck2, perm: "test_logs" },
    ],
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
      { path: "/emails", label: "nav.emails", icon: Mail, perm: "emails" },
      { path: "/team", label: "nav.team", icon: UserCog, perm: "team" },
    ],
  },
  {
    // The reviewer's own module, at the bottom: their dashboard at /dashboard, then the questions waiting for review.
    label: "nav.group.review",
    items: [
      { path: "/review-dashboard", label: "nav.reviewDashboard", icon: LayoutDashboard, perm: "review_dashboard", home: true, exact: true, unless: "dashboard" },
      { path: "/review", label: "nav.review", icon: ShieldCheck, perm: "review", exact: true },
    ],
  },
];

/** Flat list of permitted workspace links for roles whose home is /dashboard without main/review analytics. */
export function adminLinksFor(user: Parameters<typeof can>[0], base: string, t: (k: MessageKey) => string) {
  return NAV.flatMap((g) => g.items)
    .filter((n) => can(user, n.perm) && !(n.unless && can(user, n.unless)))
    .filter((n) => itemPath(n, user) !== "")
    .map((n) => ({ to: `${base}${n.path}`, label: t(n.label), icon: n.icon }));
}

/** The first admin page this member may open (their landing page when the Dashboard isn't theirs). */
export function firstAdminPath(user: Parameters<typeof can>[0]): string | null {
  const item = NAV.flatMap((g) => g.items).find((n) => can(user, n.perm));
  return item ? `/dashboard${itemPath(item, user)}` : null;
}

/** Guards a page by permission (UI only — backend enforces the same rules). */
export function RequirePermission({ perm, children }: { perm: Permission; children: ReactNode }) {
  const { user } = useAuth();
  if (!can(user, perm))
    return (
      <div className="rounded-2xl border border-navy-100 bg-white p-6 text-center shadow-card">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-xl icon-chip">
          <Lock className="h-5 w-5" />
        </span>
        <p className="mt-3 font-semibold text-navy-900">You don’t have access to this section</p>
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

  const base = "/dashboard";
  const grouped: NavGroup[] = NAV.map((g) => ({
    label: g.label ? t(g.label) : "",
    items: g.items
      .filter((n) => can(user, n.perm) && !(n.unless && can(user, n.unless)))
      .map((n) => {
        const path = itemPath(n, user);
        const to = `${base}${path}`;
        // A whole path segment must match: /dashboard/tests is not active on /dashboard/tests-taken.
        const under = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
        const active = (n.exact || path === "" ? pathname === to : under(to)) || !!n.also?.some((p) => under(`${base}${p}`));
        return { to, label: t(n.label), icon: n.icon, active };
      }),
  })).filter((g) => g.items.length);
  if (user && !grouped.some((g) => g.items.some((i) => i.to === base))) {
    grouped.unshift({
      label: "",
      items: [{ to: base, label: t("nav.dashboard"), icon: LayoutDashboard, active: pathname === base }],
    });
  }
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
        header={
          <TopBar
            page={page}
            onMenu={() => setDrawer(true)}
            right={
              user && (
                <>
                  {can(user, "test_logs") && <AdminAlertsBell />}
                  <AccountMenu name={user.name} email={user.email} role={roleLabel} entries={entries} />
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