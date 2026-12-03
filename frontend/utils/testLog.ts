import { API_BASE_URL, DEMO_MODE } from "./config";
import { tokenStore } from "@/services/http";

/**
 * The test log (admin → Test logs): what the student does inside a running test — options chosen,
 * question moves, marks, the submit box, tab / app switches with time away, full screen, offline,
 * copy / paste. Events are queued and sent to /attempts/{id}/events in small batches, and at once
 * when the page is hidden or closed (keepalive), so a switch away is never lost.
 * Start, counted warnings and submit are written by the server itself.
 */

export type TestLogType =
  | "opened"
  | "answer_select"
  | "answer_clear"
  | "mark"
  | "unmark"
  | "navigate"
  | "palette_open"
  | "submit_dialog_open"
  | "submit_dialog_cancel"
  | "submit_confirm"
  | "tab_hidden"
  | "tab_visible"
  | "window_blur"
  | "window_focus"
  | "fullscreen_exit"
  | "fullscreen_enter"
  | "warning_shown"
  | "copy"
  | "paste"
  | "right_click"
  | "offline"
  | "online"
  | "time_up"
  | "left_submit"
  | "other_device"
  | "page_close";

interface Queued {
  type: TestLogType;
  q?: number;
  data?: Record<string, unknown>;
  durationMs?: number;
  at: string;
}

const queues = new Map<string, Queued[]>();
let timer: ReturnType<typeof setTimeout> | null = null;

const enabled = () => typeof window !== "undefined" && !DEMO_MODE;

/** Log one event of a test. q = question number (1-based). */
export function logTest(attemptId: string, type: TestLogType, extra: { q?: number; data?: Record<string, unknown>; durationMs?: number } = {}): void {
  if (!enabled() || !attemptId) return;
  const list = queues.get(attemptId) ?? [];
  list.push({ type, ...extra, durationMs: extra.durationMs != null ? Math.max(0, Math.round(extra.durationMs)) : undefined, at: new Date().toISOString() });
  queues.set(attemptId, list);
  // Leaving the screen is sent straight away: the page may not come back.
  if (type === "tab_hidden" || type === "page_close" || type === "left_submit" || list.length >= 30) flushTestLog();
  else if (!timer) timer = setTimeout(flushTestLog, 3000);
}

/** Send everything queued. keepalive lets it finish while the tab is hidden or closing. */
export function flushTestLog(): void {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (!enabled()) return;
  const token = tokenStore.get();
  queues.forEach((list, attemptId) => {
    while (list.length) {
      const events = list.splice(0, 50);
      const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      fetch(`${API_BASE_URL}/attempts/${encodeURIComponent(attemptId)}/events`, { method: "POST", headers, body: JSON.stringify({ events }), keepalive: true }).catch(() => {
        // Offline: put them back and try again shortly.
        const back = queues.get(attemptId) ?? [];
        queues.set(attemptId, [...events, ...back].slice(0, 500));
        if (!timer) timer = setTimeout(flushTestLog, 8000);
      });
    }
  });
}
