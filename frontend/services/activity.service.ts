import { http } from "./http";

export interface ActivityItem {
  /** Student number shown to people ("SS-0028"); ids arrive as encrypted tokens. */ userCode?: string;
  id: string;
  sessionId: string;
  userType: string;
  userId: string | null;
  name: string | null;
  email: string | null;
  phone: string | null;
  pageUrl: string;
  pageTitle: string | null;
  referrer: string | null;
  category: string;
  action: string;
  label: string | null;
  data: Record<string, unknown> | null;
  step: number | null;
  status: "info" | "success" | "warning" | "error";
  error: string | null;
  durationMs: number | null;
  device: string | null;
  ip: string | null;
  at: string;
}

export interface ActivitySummary {
  days: number;
  sessions: number;
  students: number;
  activeUsers?: ActivityStudent[];
  pageViews: number;
  errors: number;
  topPages: { page: string; views: number; visitors: number }[];
  avgTimeOnPage: { page: string; avgSeconds: number; leaves: number }[];
  backFrom: { page: string | null; count: number }[];
  exitPages: { page: string; count: number }[];
  topActions: { category: string; action: string; count: number }[];
}

export interface ActivityQuery {
  page?: number;
  perPage?: number;
  userId?: string;
  sessionId?: string;
  userType?: string;
  category?: string;
  status?: string;
  q?: string;
  from?: string;
  to?: string;
  days?: number;
}

export interface ActivityDateGroup {
  date: string;
  count: number;
}

export const activityService = {
  list: (q: ActivityQuery) => http.page<ActivityItem>("/admin/activity", { query: { perPage: 50, ...q } as Record<string, string | number | undefined> }),
  dates: (q: ActivityQuery): Promise<ActivityDateGroup[]> => http.get("/admin/activity/dates", { query: q as Record<string, string | number | undefined> }),
  summary: (days = 7, userId?: string): Promise<ActivitySummary> => http.get("/admin/activity/summary", { query: { days, userId } }),
  /** Find a student by ID, name, email or mobile. */
  students: (q: string): Promise<ActivityStudent[]> => http.get("/admin/activity/students", { query: { q } }),
};

export interface ActivityStudent {
  /** Student number shown to people ("SS-0028"); ids arrive as encrypted tokens. */
  code?: string;
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  events: number;
  lastSeen: string | null;
};
