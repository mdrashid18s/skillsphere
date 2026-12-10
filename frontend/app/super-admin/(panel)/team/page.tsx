"use client";

import { useState } from "react";
import { KeyRound, ShieldCheck, SlidersHorizontal, UserPlus, Users } from "lucide-react";
import type { StaffMember } from "@/types/admin";
import { ApiError } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/contexts/ToastContext";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable } from "@/components/admin/DataTable";
import { StatusToggleButton } from "@/components/admin/StatusToggleButton";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Button, ButtonLink } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { PasswordField } from "@/components/common/Input";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";

/** Short names for the "Can open" column (the full list is on the member's access page). */
const SECTION_SHORT: Record<string, string> = {
  dashboard: "Dashboard", review_dashboard: "Review Dashboard", students: "Students", results: "Results", messages: "Messages", badges: "Badges",
  revenue: "Revenue", plans: "Plans", subscriptions: "Subscriptions", coupons: "Coupons", courses: "Courses", catalog: "Catalog", notes: "Notes",
  content_health: "Content Health", tests: "Tests", questions: "Question Bank", import: "Import", review: "Review Questions", reports: "Reports",
  test_settings: "Test Settings", adaptive: "Adaptive", test_logs: "Test Logs", activity: "Activity", review_log: "Reviewer Log",
};

/** Sections that only have View (no "view only" mark for them). */
const VIEW_ONLY = new Set(["dashboard", "review_dashboard", "results", "courses", "content_health", "activity", "review_log"]);

/** At least 8 characters with a letter and a digit (same as the server). */
const passwordError = (p: string) => (p.length < 8 || !/[A-Za-z]/.test(p) || !/\d/.test(p) ? "At least 8 characters, with letters and numbers." : undefined);

/** The sections a member can open, with "view only" marked. */
function AccessSummary({ member }: { member: StaffMember }) {
  if (member.role === "super_admin") return <span className="text-sm text-navy-500">Everything</span>;
  const entries = Object.entries(member.access);
  if (!entries.length) return <span className="text-sm text-navy-400">Nothing yet</span>;
  const shown = entries.slice(0, 4);
  return (
    <div className="flex max-w-[22rem] flex-wrap gap-1">
      {shown.map(([k, actions]) => (
        <span key={k} title={(actions ?? []).join(", ")} className="rounded-md bg-navy-50 px-1.5 py-0.5 text-xs text-navy-700">
          {SECTION_SHORT[k] ?? k}
          {actions?.length === 1 && !VIEW_ONLY.has(k) && <span className="text-navy-400"> · view only</span>}
        </span>
      ))}
      {entries.length > shown.length && <span className="px-1 py-0.5 text-xs font-medium text-navy-500">+{entries.length - shown.length} more</span>}
    </div>
  );
}

/** Admin → Team: the people who help run the platform, and what each may open and do. They sign in on the normal sign-in page. */
export default function TeamPage() {
  const toast = useToast();
  const { user } = useAuth();
  const { href } = useSite();
  const { data, loading, error, reload, setData } = useAsync(() => adminService.staff(), []);
  const [resetFor, setResetFor] = useState<StaffMember | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const replace = (m: StaffMember) => setData((prev) => (prev ?? []).map((x) => (x.id === m.id ? m : x)));

  const toggle = async (m: StaffMember) => {
    setTogglingId(m.id);
    try {
      const res = await adminService.updateStaff(m.id, { status: m.status === "active" ? "suspended" : "active" });
      replace(res);
      toast.success(res.status === "active" ? `${res.name} can sign in again` : `${res.name} is suspended`, res.status === "active" ? undefined : "They were signed out and can’t sign in until you turn them back on.");
    } catch (e) {
      toast.error("Couldn’t update", e instanceof Error ? e.message : undefined);
    } finally {
      setTogglingId(null);
    }
  };

  // Anyone active who may publish questions (the Review section with Update).
  const reviewers = data?.filter((m) => m.role !== "super_admin" && m.status === "active" && m.access.review?.includes("update")).length ?? 0;

  return (
    <RequirePermission perm="team">
      <PageHeader
        title="Team"
        description="Add members with a role — built in or your own — and choose what each one can open and do."
        action={
          <ButtonLink href={href("/team/new")} leftIcon={<UserPlus />}>
            Add member
          </ButtonLink>
        }
      />
      {data && reviewers === 0 && (
        <div className="mb-4 flex gap-3 rounded-2xl border border-warning-500/20 bg-warning-50 p-4 text-sm text-warning-800">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            There is no active reviewer yet. Until you add one, you (the super admin) publish the questions from <b>Review Questions</b>.
          </p>
        </div>
      )}
      <Card>
        {loading && !data ? (
          <CardSkeleton lines={5} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : (
          <DataTable
            rows={data ?? []}
            rowKey={(m) => m.id}
            empty={<EmptyState icon={<Users className="h-5 w-5" />} title="No team members yet" description="Add a reviewer to start reviewing questions." />}
            columns={[
              {
                key: "n",
                header: "Member",
                cell: (m) => (
                  <div>
                    <p className="font-semibold text-navy-900">
                      {m.name}
                      {String(user?.id) === m.id && <span className="ml-1.5 text-xs font-normal text-navy-400">(you)</span>}
                    </p>
                    <p className="text-xs text-navy-500">
                      {m.email} · +91 {m.mobile}
                    </p>
                  </div>
                ),
              },
              {
                key: "r",
                header: "Role",
                cell: (m) => (
                  <span className="whitespace-nowrap">
                    <Badge tone={m.role === "super_admin" ? "violet" : m.role === "reviewer" ? "info" : "neutral"}>{m.roleName}</Badge>
                  </span>
                ),
              },
              {
                key: "a",
                header: "Can open",
                cell: (m) => <AccessSummary member={m} />,
              },
              { key: "w", header: "Written", align: "right", cell: (m) => m.written.toLocaleString("en-IN") },
              { key: "v", header: "Reviewed", align: "right", cell: (m) => m.reviewed.toLocaleString("en-IN") },
              {
                key: "s",
                header: "Status",
                cell: (m) =>
                  m.role === "super_admin" ? (
                    <Badge tone="success">Active</Badge>
                  ) : (
                    <StatusToggleButton
                      active={m.status === "active"}
                      busy={togglingId === m.id}
                      label={m.status === "active" ? "Active" : "Suspended"}
                      title={m.status === "active" ? "Click to suspend (signs them out)" : "Click to let them sign in again"}
                      onToggle={() => void toggle(m)}
                    />
                  ),
              },
              {
                key: "x",
                header: "",
                align: "right",
                mobile: "footer",
                cell: (m) =>
                  m.role !== "super_admin" && (
                    <div className="flex flex-wrap justify-end gap-1">
                      <ButtonLink href={href(`/team/${m.id}`)} size="sm" variant="ghost" leftIcon={<SlidersHorizontal />}>
                        Edit access
                      </ButtonLink>
                      <Button size="sm" variant="ghost" leftIcon={<KeyRound />} onClick={() => setResetFor(m)}>
                        New password
                      </Button>
                    </div>
                  ),
              },
            ]}
          />
        )}
      </Card>

      <PasswordModal
        member={resetFor}
        onClose={() => setResetFor(null)}
        onSaved={(m) => {
          setResetFor(null);
          toast.success("Password changed", `Share the new password with ${m.name}. They were signed out.`);
        }}
      />
    </RequirePermission>
  );
}

function PasswordModal({ member, onClose, onSaved }: { member: StaffMember | null; onClose: () => void; onSaved: (m: StaffMember) => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!member) return;
    const er = passwordError(password);
    setError(er);
    if (er) return;
    setSaving(true);
    try {
      const m = await adminService.updateStaff(member.id, { password });
      setPassword("");
      onSaved(m);
    } catch (e) {
      setError(e instanceof ApiError ? (e.field("password") ?? e.message) : "Couldn’t change the password.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      open={!!member}
      onClose={onClose}
      locked={saving}
      size="sm"
      title={`New password for ${member?.name ?? ""}`}
      description="They are signed out and sign in again with the new password."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button leftIcon={<KeyRound />} loading={saving} onClick={() => void save()}>
            Change password
          </Button>
        </>
      }
    >
      <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => (setPassword(e.target.value), setError(undefined))} error={error} data-autofocus />
    </Modal>
  );
}
