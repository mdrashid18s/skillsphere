"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Megaphone, Pencil, Send, Trash2, Undo2 } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { useRouteParams } from "@/hooks/useRouteParams";
import { useSite } from "@/contexts/SiteContext";
import { useAuth } from "@/contexts/AuthContext";
import { adminAnnouncementService } from "@/services/announcement.service";
import { AnnouncementPhoto, PriorityBadge, PriorityIcon, announcementDate } from "@/components/announcements/AnnouncementParts";
import { AnnouncementText } from "@/components/announcements/AnnouncementText";
import { ANNOUNCEMENT_STATE, useAnnouncementActions } from "@/components/admin/announcementAdmin";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Button, ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { can } from "@/utils/rbac";
import { formatRelative } from "@/utils/format";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <dt className="shrink-0 text-[13px] text-navy-500">{label}</dt>
      <dd className="min-w-0 break-words text-right text-[13px] font-medium text-navy-800">{children}</dd>
    </div>
  );
}

/** Announcements → one announcement: the full message, who it went to, its status, and the actions. (On phones the list opens this page.) */
export default function AnnouncementDetailPage() {
  const { id } = useRouteParams<{ id: string }>();
  const { href } = useSite();
  const router = useRouter();
  const { user } = useAuth();
  const mayUpdate = can(user, "announcements.update");
  const mayDelete = can(user, "announcements.delete");
  const { act, actingId } = useAnnouncementActions();
  const { data: a, loading, error, reload } = useAsync(() => adminAnnouncementService.get(id), [id]);

  const back = (
    <ButtonLink href={href("/announcements")} variant="outline" size="sm" leftIcon={<ArrowLeft className="h-4 w-4" />}>
      Back
    </ButtonLink>
  );

  return (
    <RequirePermission perm="announcements">
      <PageHeader title="Announcement" description="Full message" action={back} />

      {loading && !a ? (
        <CardSkeleton label="Loading announcement…" lines={8} />
      ) : error || !a ? (
        error?.status === 404 ? (
          <EmptyState icon={<Megaphone className="h-5 w-5" />} title="Announcement not found" description="It may be deleted." action={back} />
        ) : (
          <ErrorState message={error?.message ?? "Couldn't load the announcement."} onRetry={reload} />
        )
      ) : (
        <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
          <Card className="min-w-0 lg:col-span-2">
            <article className="p-4 sm:p-6">
              <header className="flex min-w-0 gap-3 border-b border-navy-100 pb-4">
                <PriorityIcon priority={a.priority} />
                <div className="min-w-0 flex-1">
                  <h2 className="break-words font-display text-lg font-bold leading-snug text-navy-900 sm:text-xl">{a.title}</h2>
                  <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-navy-500">
                    <Badge tone={ANNOUNCEMENT_STATE[a.state].tone}>{ANNOUNCEMENT_STATE[a.state].label}</Badge>
                    <PriorityBadge priority={a.priority} />
                  </p>
                </div>
              </header>
              <AnnouncementText body={a.body} content={a.content} className="break-words pt-4" />
              {a.imageUrl && <AnnouncementPhoto url={a.imageUrl} title={a.title} />}
            </article>
          </Card>

          <div className="min-w-0 space-y-3 sm:space-y-4">
            <Card className="px-4 py-1.5 sm:px-5">
              <dl className="divide-y divide-navy-100">
                <Row label="Send to">{a.audienceLabel}</Row>
                <Row label={a.state === "scheduled" ? "Goes out" : "Published"}>{a.state === "draft" ? "—" : announcementDate(a.publishedAt)}</Row>
                <Row label="Expires">{a.expiresAt ? announcementDate(a.expiresAt) : "Never"}</Row>
                <Row label="Read by">{a.reads}</Row>
                <Row label="Written by">{a.createdBy ?? "—"}</Row>
                <Row label="Updated">
                  {a.updatedAt ? formatRelative(a.updatedAt) : "—"}
                  {a.updatedBy && <span className="block text-xs font-normal text-navy-400">by {a.updatedBy}</span>}
                </Row>
              </dl>
            </Card>

            {(mayUpdate || mayDelete) && (
              <Card className="grid grid-cols-2 gap-2 p-3 sm:p-4">
                {mayUpdate && (
                  <ButtonLink href={href(`/announcements/${a.id}/edit`)} variant="outline" leftIcon={<Pencil className="h-4 w-4" />}>
                    Edit
                  </ButtonLink>
                )}
                {mayUpdate && (a.state === "draft" || a.state === "unpublished") && (
                  <Button leftIcon={<Send className="h-4 w-4" />} loading={actingId === a.id} onClick={async () => (await act(a, "publish")) && reload()}>
                    Publish
                  </Button>
                )}
                {mayUpdate && (a.state === "live" || a.state === "scheduled") && (
                  <Button variant="outline" leftIcon={<Undo2 className="h-4 w-4" />} loading={actingId === a.id} onClick={async () => (await act(a, "unpublish")) && reload()}>
                    Unpublish
                  </Button>
                )}
                {mayDelete && (
                  <Button
                    variant="outline"
                    className="col-span-2 text-danger-600 hover:bg-danger-50"
                    leftIcon={<Trash2 className="h-4 w-4" />}
                    disabled={actingId === a.id}
                    onClick={async () => (await act(a, "delete")) && router.push(href("/announcements"))}
                  >
                    Delete
                  </Button>
                )}
              </Card>
            )}
          </div>
        </div>
      )}
    </RequirePermission>
  );
}
