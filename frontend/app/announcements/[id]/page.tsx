"use client";

import { useEffect } from "react";
import { ArrowLeft, Megaphone } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { useRouteParams } from "@/hooks/useRouteParams";
import { ANNOUNCEMENTS_READ_EVENT, announcementService } from "@/services/announcement.service";
import { ANNOUNCEMENT_EDGE, AnnouncementArticle } from "@/components/announcements/AnnouncementParts";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ButtonLink } from "@/components/common/Button";
import { Card } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { cn } from "@/utils/cn";

/**
 * One announcement on its own page, the full message with room for long content.
 * Opening it marks it read (and tells the bell).
 */
export default function AnnouncementDetailPage() {
  const { id } = useRouteParams<{ id: string }>();
  const { data: a, loading, error, reload } = useAsync(() => announcementService.get(id), [id]);

  useEffect(() => {
    if (!a || a.read) return;
    void announcementService
      .read(a.id)
      .then(() => window.dispatchEvent(new Event(ANNOUNCEMENTS_READ_EVENT)))
      .catch(() => undefined);
  }, [a]);

  const back = (
    <ButtonLink href="/announcements" variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
      All announcements
    </ButtonLink>
  );

  return (
    <>
      <PageHeader title="Announcement" description="From SkillSphere" action={back} />

      {loading && !a ? (
        <CardSkeleton label="Loading announcement…" lines={6} />
      ) : error || !a ? (
        error?.status === 404 ? (
          <EmptyState icon={<Megaphone className="h-5 w-5" />} title="Not available" description="Removed or ended" action={back} />
        ) : (
          <ErrorState message={error?.message ?? "Couldn't load the announcement."} onRetry={reload} />
        )
      ) : (
        <Card className={cn("min-w-0 overflow-hidden border-t-4", ANNOUNCEMENT_EDGE[a.priority])}>
          <AnnouncementArticle item={a} />
        </Card>
      )}
    </>
  );
}
