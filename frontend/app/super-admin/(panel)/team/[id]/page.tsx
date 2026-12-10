"use client";

import { useParams } from "next/navigation";
import { Crown, UserX } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { useSite } from "@/contexts/SiteContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { MemberAccessForm } from "@/components/admin/MemberAccessForm";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";

/** Team → Edit access: change a member's role and the sections / actions they get. */
export default function EditMemberPage() {
  const { id } = useParams<{ id: string }>();
  const { href } = useSite();
  const data = useAsync(async () => {
    const [meta, member] = await Promise.all([adminService.staffMeta(), adminService.staffMember(id)]);
    return { meta, member };
  }, [id]);
  const back = <ButtonLink href={href("/team")}>Back to Team</ButtonLink>;

  return (
    <RequirePermission perm="team">
      {data.data ? (
        data.data.member.role === "super_admin" ? (
          <EmptyState icon={<Crown className="h-5 w-5" />} title="The super admin has full access" description="Their access can't be changed." action={back} />
        ) : (
          <MemberAccessForm key={data.data.member.id} meta={data.data.meta} member={data.data.member} />
        )
      ) : data.error ? (
        data.error.status === 404 || data.error.status === 403 ? (
          <EmptyState icon={<UserX className="h-5 w-5" />} title="Member not found" description="They may have been removed." action={back} />
        ) : (
          <ErrorState message={data.error.message} onRetry={data.reload} />
        )
      ) : (
        <CardSkeleton lines={12} />
      )}
    </RequirePermission>
  );
}
