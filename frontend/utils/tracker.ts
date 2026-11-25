import { API_BASE_URL, DEMO_MODE } from "./config";
import { tokenStore } from "@/services/http";

/**
 * Journey tracking (activity_logs). Events are queued and sent in small batches every few seconds,
 * and once more when the tab is hidden or closed. Typed values (passwords, answers, emails) are never
 * sent: only what was clicked or opened, where, and how long a page was open.
 */

export interface TrackEvent {
  category: string;
  action: string;
  label?: string;
  data?: Record<string, unknown>;
  step?: number;
  status?: "info" | "success" | "warning" | "error";
  error?: string;
  durationMs?: number;
  /** Defaults to the current page. */
  url?: string;
  title?: string;
  referrer?: string;
}

type Queued = TrackEvent & { url: string; at: string };

const SESSION_KEY = "ss_track_session";
let queue: Queued[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

/** One id per browser tab visit (sessionStorage), like the Hope project's session_id. */
export function trackingSession(): string {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return "s_nostorage";
  }
}

export const currentPath = () => (typeof window === "undefined" ? "" : window.location.pathname + window.location.search);

const enabled = () => typeof window !== "undefined" && !DEMO_MODE;

/** Queue one event. */
export function track(e: TrackEvent): void {
  if (!enabled()) return;
  queue.push({
    ...e,
    label: e.label?.slice(0, 255),
    url: (e.url ?? currentPath()).slice(0, 500),
    title: (e.title ?? document.title)?.slice(0, 255),
    referrer: e.referrer?.slice(0, 500),
    error: e.error?.slice(0, 2000),
    at: new Date().toISOString(),
  });
  if (queue.length >= 25) flush();
  else if (!timer) timer = setTimeout(flush, 4000);
}

/** Send what is queued. keepalive lets the request finish while the page is closing. */
export function flush(): void {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (!queue.length || !enabled()) return;
  const events = queue.splice(0, 50);
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  fetch(`${API_BASE_URL}/track`, { method: "POST", headers, body: JSON.stringify({ sessionId: trackingSession(), events }), keepalive: true }).catch(() => undefined);
  if (queue.length) timer = setTimeout(flush, 1000);
}
