"use client";

import { useState } from "react";
import { adminAnnouncementService, type AdminAnnouncement, type AnnouncementState } from "@/services/announcement.service";
import { announcementDate } from "@/components/announcements/AnnouncementParts";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";

/** How each state looks in the admin list and on the detail page. */
export const ANNOUNCEMENT_STATE: Record<AnnouncementState, { label: string; tone: "success" | "info" | "neutral" | "warning" | "danger" }> = {
  live: { label: "Live", tone: "success" },
  scheduled: { label: "Scheduled", tone: "info" },
  draft: { label: "Draft", tone: "neutral" },
  expired: { label: "Expired", tone: "warning" },
  unpublished: { label: "Unpublished", tone: "danger" },
};

export type AnnouncementAction = "publish" | "unpublish" | "delete";

/**
 * Publish / unpublish / delete with the confirm step and toasts, shared by the list and the detail page.
 * `act` resolves true when the change went through.
 */
export function useAnnouncementActions() {
  const toast = useToast();
  const confirm = useConfirm();
  const [actingId, setActingId] = useState<string | null>(null);

  const act = async (a: AdminAnnouncement, what: AnnouncementAction): Promise<boolean> => {
    const ask = {
      publish: {
        title: "Publish this announcement?",
        message: `"${a.title}" goes out to ${a.audience === "all" ? "every student" : a.audienceLabel}${a.publishedAt && new Date(a.publishedAt) > new Date() ? ` on ${announcementDate(a.publishedAt)}` : " now"}.`,
        confirmLabel: "Publish",
        tone: undefined,
      },
      unpublish: { title: "Unpublish this announcement?", message: `Students stop seeing "${a.title}". You can publish it again later.`, confirmLabel: "Unpublish", tone: "danger" as const },
      delete: { title: "Delete this announcement?", message: `"${a.title}" and its read records are removed for good.`, confirmLabel: "Delete", tone: "danger" as const },
    }[what];
    if (!(await confirm(ask))) return false;
    setActingId(a.id);
    try {
      if (what === "delete") await adminAnnouncementService.remove(a.id);
      else await adminAnnouncementService[what](a.id);
      toast.success(what === "delete" ? "Announcement deleted" : what === "publish" ? "Announcement published" : "Announcement unpublished");
      return true;
    } catch (e) {
      toast.error("Couldn't update the announcement", e instanceof Error ? e.message : undefined);
      return false;
    } finally {
      setActingId(null);
    }
  };

  return { act, actingId };
}
