"use client";

import { useRouter } from "@/hooks/useNavRouter";
import { ChevronRight, ShieldCheck, UserPlus, Users } from "lucide-react";
import { adminService } from "@/services/admin.service";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { Avatar } from "@/components/common/Avatar";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";

/**
 * Admin → Team: a list of the people who help run the platform (name, role, status). A row opens the
 * member's page with their contact, sign-in on/off, new password, work counts and access. They sign in on
 * the normal sign-in page.
 */
export default function TeamPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => adminService.staff(), []);

  // Anyone active who may publish questions (the Review section with Update).
  const reviewers = data?.filter((m) => m.role !== "super_admin" && m.status === "active" && m.access.review?.includes("update")).length ?? 0;

  return (
    <RequirePermission perm="team">
      <PageHeader
        title="Team"
        description="Members, roles and what they can access."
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
          <CardSkeleton label="Loading team…" lines={5} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : (
          <DataTable
            dense
            rows={data ?? []}
            rowKey={(m) => m.id}
            // The super admin has full access and no member page.
            isRowClickable={(m) => m.role !== "super_admin"}
            onRowClick={(m) => router.push(href(`/team/${m.id}`))}
            empty={<EmptyState icon={<Users className="h-5 w-5" />} title="No team members yet" description="Add a reviewer to start reviewing questions." />}
            columns={[
              {
                key: "n",
                header: "Member",
                cell: (m) => (
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={m.name} size="sm" />
                    <span className="min-w-0 font-semibold text-navy-900">
                      {m.name}
                      {String(user?.id) === m.id && <span className="ml-1.5 text-xs font-normal text-navy-400">(you)</span>}
                    </span>
                  </span>
                ),
              },
              {
                key: "r",
                header: "Role",
                mobile: "badge",
                cell: (m) => (
                  <span className="whitespace-nowrap">
                    <Badge tone={m.role === "super_admin" ? "violet" : m.role === "reviewer" ? "info" : "neutral"}>{m.roleName}</Badge>
                  </span>
                ),
              },
              {
                key: "s",
                header: "Status",
                cell: (m) => <Badge tone={m.role === "super_admin" || m.status === "active" ? "success" : "danger"}>{m.role === "super_admin" || m.status === "active" ? "Active" : "Suspended"}</Badge>,
              },
              {
                key: "x",
                header: "",
                align: "right",
                mobile: "actions",
                cell: (m) => (m.role === "super_admin" ? <span className="block w-4" aria-hidden /> : <ChevronRight className="ml-auto h-4 w-4 text-navy-300" aria-hidden />),
              },
            ]}
          />
        )}
      </Card>
    </RequirePermission>
  );
}
