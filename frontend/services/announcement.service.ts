import { http } from "./http";
import { DEMO_MODE } from "@/utils/config";
import type { RichDoc } from "@/types/email";

/* Announcements: written in the admin panel, read by students (bell + Announcements page). */

export type AnnouncementPriority = "normal" | "important" | "urgent";
/** Saved status. */
export type AnnouncementStatus = "draft" | "published" | "unpublished";
/** Status as the admin list shows it: a published one is scheduled, live or expired by its dates. */
export type AnnouncementState = "draft" | "scheduled" | "live" | "expired" | "unpublished";

export interface Announcement {
  id: string;
  title: string;
  /** The message as plain text (search, list lines). */
  content: string;
  /** The formatted message (the editor's document); null for an older one: then content is shown. */
  body: RichDoc | null;
  /** Optional photo, shown in full on the announcement's own page. */
  imageUrl: string | null;
  priority: AnnouncementPriority;
  publishedAt: string | null;
  expiresAt: string | null;
  read: boolean;
}

/** all: every student · class: School students (one class, or all with no classId) · entrance: Entrance students (one exam, or all). */
export type AnnouncementAudience = "all" | "class" | "entrance";

export interface AdminAnnouncement {
  id: string;
  title: string;
  content: string;
  body: RichDoc | null;
  imageUrl: string | null;
  priority: AnnouncementPriority;
  audience: AnnouncementAudience;
  classId: string | null;
  examId: string | null;
  /** "All students" · "School · Class 10" · "Entrance · All exams" … */
  audienceLabel: string;
  status: AnnouncementStatus;
  state: AnnouncementState;
  publishedAt: string | null;
  expiresAt: string | null;
  /** Students who have read it. */
  reads: number;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface AnnouncementStats {
  total: number;
  live: number;
  scheduled: number;
  draft: number;
  expired: number;
  unpublished: number;
  /** Students on the platform (for "read by x of y"). */
  students: number;
}

export interface AnnouncementInput {
  title: string;
  /** The words of ody; the server makes it again from ody. */
  content: string;
  /** The formatted message. */
  body: RichDoc;
  priority: AnnouncementPriority;
  audience: AnnouncementAudience;
  /** With audience "class": the class (null = every class). */
  classId: string | null;
  /** With audience "entrance": the exam (null = every exam). */
  examId: string | null;
  /** draft: keep for later · publish: out now, or at publishAt when that is ahead. */
  action: "draft" | "publish";
  publishAt: string | null;
  expiresAt: string | null;
}

export interface AudienceOption {
  id: string;
  name: string;
  isActive: boolean;
}

/** Classes (School) and exams (Entrance) for the announcement form's second dropdown. */
export interface AnnouncementAudiences {
  classes: AudienceOption[];
  exams: AudienceOption[];
}

interface PageMeta {
  page: number;
  perPage: number;
  total: number;
}

const EMPTY_FEED = { data: [] as Announcement[], meta: { page: 1, perPage: 10, total: 0 }, unread: 0 };

export const announcementService = {
  list: (q: { filter?: "all" | "unread"; page?: number; perPage?: number } = {}): Promise<{ data: Announcement[]; meta: PageMeta; unread: number }> =>
    DEMO_MODE ? Promise.resolve(EMPTY_FEED) : http.get("/announcements", { query: q, raw: true }),
  unreadCount: (): Promise<{ unread: number }> => (DEMO_MODE ? Promise.resolve({ unread: 0 }) : http.get("/announcements/unread-count")),
  get: (id: string): Promise<Announcement> => http.get(`/announcements/${id}`),
  read: (id: string): Promise<{ unread: number }> => http.post(`/announcements/${id}/read`),
  readAll: (): Promise<{ unread: number }> => http.post("/announcements/read-all"),
};

export const adminAnnouncementService = {
  list: (q: { state?: AnnouncementState; priority?: AnnouncementPriority; q?: string; page?: number; perPage?: number } = {}): Promise<{ data: AdminAnnouncement[]; meta: PageMeta; stats: AnnouncementStats }> =>
    http.get("/admin/announcements", { query: q, raw: true }),
  get: (id: string): Promise<AdminAnnouncement> => http.get(`/admin/announcements/${id}`),
  audiences: (): Promise<AnnouncementAudiences> => http.get("/admin/announcements/audiences"),
  save: (input: AnnouncementInput, id?: string): Promise<AdminAnnouncement> => (id ? http.put(`/admin/announcements/${id}`, input) : http.post("/admin/announcements", input)),
  /** Puts a photo on it (JPG / PNG / WebP / GIF, up to 5 MB), replacing any earlier one. */
  uploadImage: (id: string, file: File): Promise<AdminAnnouncement> => {
    const fd = new FormData();
    fd.append("image", file);
    return http.post(`/admin/announcements/${id}/image`, fd, { timeout: 60000 });
  },
  removeImage: (id: string): Promise<AdminAnnouncement> => http.delete(`/admin/announcements/${id}/image`),
  publish: (id: string): Promise<AdminAnnouncement> => http.post(`/admin/announcements/${id}/publish`),
  unpublish: (id: string): Promise<AdminAnnouncement> => http.post(`/admin/announcements/${id}/unpublish`),
  remove: (id: string): Promise<void> => http.delete(`/admin/announcements/${id}`),
};

/** Fired on window when a student reads announcements, so the bell updates its count at once. */
export const ANNOUNCEMENTS_READ_EVENT = "ss:announcements-read";

/** Photos the server takes (same rule as the API). */
export const ANNOUNCEMENT_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const ANNOUNCEMENT_IMAGE_MAX_MB = 5;

export const PRIORITY_LABEL: Record<AnnouncementPriority, string> = { normal: "Normal", important: "Important", urgent: "Urgent" };
