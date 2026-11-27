"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Activity, BarChart3, Footprints, HeartPulse, History, TicketPercent, BookOpenText, ClipboardCheck, CreditCard, FileQuestion, Flag, FolderTree, Inbox, IndianRupee, KeyRound, Lock, LogOut, SlidersHorizontal, Timer, Upload, Users } from "lucide-react";
import { RequireAuth } from "@/components/common/RequireAuth";
import { AccountMenu, PortalFrame, SidebarBrand, SidebarIdentity, SidebarNav, TopBar, type MenuEntry, type NavGroup } from "@/components/common/PortalChrome";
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
      { path: "/audit", label: "nav.audit", icon: History, perm: "audit.view" },
    ],
  },
  {
    label: "nav.group.students",
    items: [
      { path: "/students", label: "nav.students", icon: Users, perm: "students.manage" },
      { path: "/results", label: "nav.results", icon: ClipboardCheck, perm: "results.view" },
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
      { path: "/skill-config", label: "nav.skillConfig", icon: SlidersHorizontal, perm: "skill.configure" },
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
      <SidebarBrand href={base} subtitle="Control Hub" />
      <SidebarIdentity title={user?.name ?? "SkillSphere HQ"} subtitle={roleLabel} />
      <div className="flex min-h-0 flex-1 flex-col">
        <SidebarNav groups={groups} label="Admin" onNavigate={() => setDrawer(false)} />
      </div>
      <div className="-mx-4 mt-3 border-t border-navy-100 px-4 pt-3">
        <button onClick={() => void signOut()} className="flex w-full items-center gap-3.5 rounded-xl px-4 py-2.5 text-[14.5px] font-medium text-navy-600 transition hover:bg-danger-50 hover:text-danger-700">
          <LogOut className="h-5 w-5" /> {t("nav.signOut")}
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
        header={<TopBar section={t("section.admin")} page={page} onMenu={() => setDrawer(true)} right={user && <AccountMenu name={user.name} email={user.email} role={roleLabel} entries={entries} />} />}
      >
        <main id="main" className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </main>
      </PortalFrame>
    </RequireAuth>
  );
}