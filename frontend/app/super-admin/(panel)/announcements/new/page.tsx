"use client";

import { useAsync } from "@/hooks/useAsync";
import { adminAnnouncementService } from "@/services/announcement.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { AnnouncementForm } from "@/components/admin/AnnouncementForm";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";

/** Announcements → New: message, School / Entrance (then the class or exam), priority, schedule. */
export default function NewAnnouncementPage() {
  const audiences = useAsync(() => adminAnnouncementService.audiences(), []);
  return (
    <RequirePermission perm="announcements.add">
      {audiences.data ? (
        <AnnouncementForm audiences={audiences.data} />
      ) : audiences.error ? (
        <ErrorState message={audiences.error.message} onRetry={audiences.reload} />
      ) : (
        <CardSkeleton label="Loading announcement…" lines={10} />
      )}
    </RequirePermission>
  );
}
