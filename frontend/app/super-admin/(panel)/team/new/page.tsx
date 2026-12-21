"use client";

import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { MemberAccessForm } from "@/components/admin/MemberAccessForm";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";

/** Team → Add member: role, details, then the sections and actions they get. */
export default function AddMemberPage() {
  const meta = useAsync(() => adminService.staffMeta(), []);
  return (
    <RequirePermission perm="team">
      {meta.data ? <MemberAccessForm meta={meta.data} /> : meta.error ? <ErrorState message={meta.error.message} onRetry={meta.reload} /> : <CardSkeleton label="Loading form…" lines={12} />}
    </RequirePermission>
  );
}
