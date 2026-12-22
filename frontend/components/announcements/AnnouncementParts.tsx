"use client";

import Link from "next/link";
import { AlertTriangle, CalendarClock, Image as ImageIcon, Megaphone, Star } from "lucide-react";
import { Badge } from "@/components/common/Badge";
import { Modal } from "@/components/common/Modal";
import { PRIORITY_LABEL, type AnnouncementPriority } from "@/services/announcement.service";
import type { RichDoc } from "@/types/email";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";
import { AnnouncementText } from "./AnnouncementText";

/** Normal stays quiet; Important is amber, Urgent red, so they stand out in a list. */
export function PriorityBadge({ priority, className }: { priority: AnnouncementPriority; className?: string }) {
  if (priority === "urgent") return <Badge tone="danger" className={className} icon={<AlertTriangle className="h-3 w-3" />}>{PRIORITY_LABEL.urgent}</Badge>;
  if (priority === "important") return <Badge tone="warning" className={className} icon={<Star className="h-3 w-3" />}>{PRIORITY_LABEL.important}</Badge>;
  return <Badge className={className}>{PRIORITY_LABEL.normal}</Badge>;
}

/** The icon chip in front of an announcement, coloured by priority. */
export function PriorityIcon({ priority }: { priority: AnnouncementPriority }) {
  const tone = priority === "urgent" ? "tone-danger" : priority === "important" ? "tone-warning" : "tone-info";
  const Icon = priority === "urgent" ? AlertTriangle : Megaphone;
  return (
    <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg icon-chip ${tone}`}>
      <Icon className="h-4 w-4" />
    </span>
  );
}

/** The announcement's photo in full width and its own height (a long poster stays readable); a tap opens it alone. */
export function AnnouncementPhoto({ url, title }: { url: string; title: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="mt-4 block overflow-hidden rounded-xl border border-navy-100 bg-surface" title="Open the photo">
      {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded photo served by the API's storage */}
      <img src={url} alt={`Photo: ${title}`} loading="lazy" className="mx-auto h-auto w-full max-w-3xl" />
    </a>
  );
}

/** Small "Photo" mark for lists (the photo itself is only on the announcement's page). */
export function PhotoMark({ className }: { className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-md bg-navy-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-navy-600 ${className ?? ""}`}>
      <ImageIcon className="h-3 w-3" /> Photo
    </span>
  );
}

export const announcementDate = (iso: string | null) => (iso ? formatDate(iso, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—");

/** What an announcement shows to a student: its own page, the popups and the preview while writing. */
export interface ShownAnnouncement {
  title: string;
  content: string;
  body?: RichDoc | null;
  priority: AnnouncementPriority;
  publishedAt: string | null;
  expiresAt?: string | null;
  imageUrl?: string | null;
}

/** The coloured top edge of an announcement's card, by priority. */
export const ANNOUNCEMENT_EDGE = { urgent: "border-t-danger-500", important: "border-t-warning-500", normal: "border-t-navy-100" } as const;

/** One announcement in full, as the student reads it on its own page (also the preview in the admin form). */
export function AnnouncementArticle({ item, className }: { item: ShownAnnouncement; className?: string }) {
  return (
    <article className={cn("p-4 sm:p-6", className)}>
      <header className="flex min-w-0 gap-3 border-b border-navy-100 pb-4">
        <PriorityIcon priority={item.priority} />
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-display text-lg font-bold leading-snug text-navy-900 sm:text-xl">{item.title}</h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-navy-500 sm:text-[13px]">
            {item.priority !== "normal" && <PriorityBadge priority={item.priority} />}
            <span>{announcementDate(item.publishedAt)}</span>
            {item.expiresAt && (
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="h-3.5 w-3.5" /> Until {announcementDate(item.expiresAt)}
              </span>
            )}
          </p>
        </div>
      </header>
      <AnnouncementText body={item.body} content={item.content} className="break-words pt-4" />
      {item.imageUrl && <AnnouncementPhoto url={item.imageUrl} title={item.title} />}
    </article>
  );
}

/** One announcement, full text (read-only). */
export function AnnouncementModal({
  item,
  onClose,
  pageHref,
}: {
  item: (ShownAnnouncement & { audienceLabel?: string }) | null;
  onClose: () => void;
  /** Where its own page is: a photo is not shown in the popup, only a link to that page. */
  pageHref?: string;
}) {
  return (
    <Modal
      open={!!item}
      onClose={onClose}
      title={item?.title ?? ""}
      description={
        item ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            <PriorityBadge priority={item.priority} /> {announcementDate(item.publishedAt)}
            {item.audienceLabel && <span className="text-navy-500">· {item.audienceLabel}</span>}
          </span>
        ) : undefined
      }
      size="lg"
    >
      {item && (
        <div className="max-h-[65vh] overflow-y-auto pr-1">
          <AnnouncementText body={item.body} content={item.content} className="break-words" />
          {item.imageUrl && (
            <p className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-surface px-3 py-2.5 text-sm text-navy-700">
              <PhotoMark /> Has a photo.
              {pageHref && (
                <Link href={pageHref} className="font-semibold text-primary-700 hover:underline">
                  Open full page
                </Link>
              )}
            </p>
          )}
          {item.expiresAt && <p className="mt-4 text-xs text-navy-500">Shown until {announcementDate(item.expiresAt)}</p>}
        </div>
      )}
    </Modal>
  );
}
