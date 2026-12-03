"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Activity, BarChart3, Footprints, HeartPulse, TicketPercent, BookOpenText, ClipboardCheck, CreditCard, FileQuestion, Flag, FolderTree, Inbox, IndianRupee, KeyRound, Lock, LogOut, ScrollText, Timer, Upload, Users } from "lucide-react";
import { RequireAuth } from "@/components/common/RequireAuth";
import { AccountMenu, PortalFrame, SidebarBrand, SidebarIdentity, SidebarLabel, SidebarNav, TopBar, type MenuEntry, type NavGroup } from "@/components/common/PortalChrome";
import { useAuth } from "@/contexts/AuthContext";
import { can, type Permission } from "@/utils/rbac";
import { usePrefs } from "@/contexts/PreferencesContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import type { MessageKey } from "@/utils/i18n";

/*
 * /super-admin… — the super admin runs everything: students, results, subscriptions, content
 * and engine settings. Items are shown only if the signed-in role has the permission (backend enforces the same).
 */
type Item = { path: string; label: MessageKey; icon: typeof Users; perm: Permission; exact?: boolean };
type Group = { label: MessageKey; items: Item[] };

const NAV: Group[] = [
  {
    label: "nav.group.overview",
    items: [
      { path: "", label: "nav.dashboard", icon: BarChart3, perm: "analytics.view", exact: true },
    ],
  },
  {
    label: "nav.group.students",
    items: [
      { path: "/students", label: "nav.students", icon: Users, perm: "students.manage" },
      { path: "/results", label: "nav.results", icon: ClipboardCheck, perm: "results.view" },
      { path: "/test-logs", label: "nav.testLogs", icon: ScrollText, perm: "results.view" },
      { path: "/activity", label: "nav.activity", icon: Footprints, perm: "students.manage" },
      { path: "/messages", label: "nav.messages", icon: Inbox, perm: "students.manage" },
      { path: "/subscriptions", label: "nav.subscriptions", icon: CreditCard, perm: "subscriptions.manage" },
      { path: "/revenue", label: "nav.revenue", icon: IndianRupee, perm: "subscriptions.manage" },
      { path: "/coupons", label: "nav.coupons", icon: TicketPercent, perm: "subscriptions.manage" },
    ],
  },
  {
    label: "nav.group.content",
    items: [
      { path: "/catalog", label: "nav.catalog", icon: FolderTree, perm: "catalog.manage" },
      { path: "/content", label: "nav.content", icon: HeartPulse, perm: "catalog.manage" },
      { path: "/questions", label: "nav.questions", icon: FileQuestion, perm: "questions.manage" },
      { path: "/reports", label: "nav.reports", icon: Flag, perm: "questions.manage" },
      { path: "/notes", label: "nav.notes", icon: BookOpenText, perm: "catalog.manage" },
      { path: "/import", label: "nav.import", icon: Upload, perm: "questions.import" },
    ],
  },
  {
    label: "nav.group.engine",
    items: [
      { path: "/test-settings", label: "nav.testSettings", icon: Timer, perm: "tests.configure" },
      { path: "/adaptive", label: "nav.adaptive", icon: Activity, perm: "adaptive.manage" },
    ],
  },
];

/** Guards a page by permission (UI only — backend enforces the same rules). */
export function RequirePermission({ perm, children }: { perm: Permission; children: ReactNode }) {
  const { user } = useAuth();
  if (!can(user?.role, perm))
    return (
      <div className="rounded-2xl border border-navy-100 bg-white p-10 text-center shadow-card">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-xl icon-chip">
          <Lock className="h-5 w-5" />
        </span>
        <p className="mt-4 font-semibold text-navy-900">You don’t have access to this section</p>
        <p className="mt-1 text-sm text-navy-500">Only the super admin can open this section.</p>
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
  const groups: NavGroup[] = NAV.map((g) => ({
    label: t(g.label),
    items: g.items
      .filter((n) => can(user?.role, n.perm))
      .map((n) => {
        const to = `${base}${n.path}`;
        return { to, label: t(n.label), icon: n.icon, active: n.exact ? pathname === to : pathname.startsWith(to) };
      }),
  })).filter((g) => g.items.length);
  const page = groups.flatMap((g) => g.items).find((i) => i.active)?.label ?? t("section.admin");
  const roleLabel = user?.role === "content_manager" ? t("role.content_manager") : t("role.super_admin");

  const signOut = async () => {
    const ok = await confirm({ title: t("confirm.signOut.title"), message: t("confirm.signOut.body"), confirmLabel: t("confirm.signOut.ok"), tone: "danger", icon: "signout" });
    if (!ok) return;
    await signout();
    router.replace("/signin");
  };
  const entries: MenuEntry[] = [
    { label: t("nav.changePassword"), icon: KeyRound, href: `${base}/account` },
    { label: t("nav.signOut"), icon: LogOut, danger: true, onSelect: () => void signOut() },
  ];

  const sidebar = (
    <>
      <SidebarBrand href={base} />
      <SidebarIdentity title={user?.name ?? "SkillSphere HQ"} subtitle={roleLabel} />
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
    <RequireAuth roles={["super_admin", "content_manager"]} fallback="/dashboard">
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