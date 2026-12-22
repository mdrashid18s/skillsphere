"use client";

import { Megaphone } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { useRouteParams } from "@/hooks/useRouteParams";
import { useSite } from "@/contexts/SiteContext";
import { adminAnnouncementService } from "@/services/announcement.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { AnnouncementForm } from "@/components/admin/AnnouncementForm";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";

/** Announcements → Edit: the same page as New, filled in. */
export default function EditAnnouncementPage() {
  const { id } = useRouteParams<{ id: string }>();
  const { href } = useSite();
  const data = useAsync(async () => {
    const [announcement, audiences] = await Promise.all([adminAnnouncementService.get(id), adminAnnouncementService.audiences()]);
    return { announcement, audiences };
  }, [id]);

  return (
    <RequirePermission perm="announcements.update">
      {data.data ? (
        <AnnouncementForm key={data.data.announcement.id} initial={data.data.announcement} audiences={data.data.audiences} />
      ) : data.error ? (
        data.error.status === 404 ? (
          <EmptyState
            icon={<Megaphone className="h-5 w-5" />}
            title="Announcement not found"
            description="It may be deleted."
            action={<ButtonLink href={href("/announcements")}>Back</ButtonLink>}
          />
        ) : (
          <ErrorState message={data.error.message} onRetry={data.reload} />
        )
      ) : (
        <CardSkeleton label="Loading announcement…" lines={10} />
      )}
    </RequirePermission>
  );
}
