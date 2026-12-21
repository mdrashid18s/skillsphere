import {
  AlertTriangle,
  Ban,
  Bookmark,
  BookmarkX,
  CheckCircle2,
  Circle,
  ClipboardCopy,
  Clock,
  Eraser,
  Eye,
  EyeOff,
  Flag,
  Grid3X3,
  LogOut,
  Maximize,
  Minimize,
  MonitorSmartphone,
  MousePointerClick,
  MoveRight,
  PlayCircle,
  RotateCcw,
  Send,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { Badge, StudentIdBadge } from "@/components/common/Badge";
import type { TestLogAttempt, TestLogEvent } from "@/services/testLog.service";

/** A student at the top of a page: the name, the grey (SS-…) id and what they are in (Class 10, an entrance exam). */
export function StudentTitle({ name, code, courses, nameClassName }: { name: ReactNode; code?: string; courses?: string[]; nameClassName?: string }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
      <h1 className={`truncate font-display text-base font-bold leading-tight capitalize text-navy-900 sm:text-xl sm:leading-tight ${nameClassName ?? ""}`}>{name}</h1>
      <StudentIdBadge id={code} />
      {(courses ?? []).map((c) => (
        <span key={c} className="inline-flex shrink-0 items-center rounded-md bg-royal-50 px-1.5 py-0.5 text-[11px] font-semibold text-royal-700 sm:text-xs">
          {c}
        </span>
      ))}
    </div>
  );
}

/** 75 → "1m 15s", 3700 → "1h 1m". */
export const span = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
};

export const dateTime = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
export const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", second: "2-digit" });

/** How the test ended, as a badge. */
export function EndBadge({ a }: { a: Pick<TestLogAttempt, "status" | "submitReason"> }) {
  if (a.status === "in_progress") return <Badge tone="info">In progress</Badge>;
  if (a.status === "submitted") return <Badge tone="success">Submitted by student</Badge>;
  if (a.submitReason === "left_window") return <Badge tone="danger">Auto · left the screen</Badge>;
  return <Badge tone="warning">Auto · time up</Badge>;
}

/** Warnings used, coloured by how close the student came to the limit. */
export function WarningsChip({ a }: { a: Pick<TestLogAttempt, "warnings" | "maxWarnings" | "screenLock"> }) {
  if (!a.screenLock) return <span className="text-xs text-navy-400">Lock off</span>;
  const tone = a.warnings === 0 ? "neutral" : a.warnings > a.maxWarnings ? "danger" : "warning";
  return (
    <Badge tone={tone} icon={<AlertTriangle className="h-3 w-3" />}>
      {Math.min(a.warnings, a.maxWarnings + 1)}/{a.maxWarnings}
    </Badge>
  );
}

type Look = { icon: typeof Circle; text: string; tone: string };

const VIA: Record<string, string> = { next: "Save & Next", previous: "Previous", palette: "question palette", keyboard: "keyboard", click: "click", submit_button: "Submit Test button", finish: "Save & Finish" };
const how = (h: unknown) => (h === "fullscreen" ? "exited full screen" : "left the test screen");

/** Icon, colour and a readable sentence for one log event. */
export function describeEvent(e: TestLogEvent): Look {
  const d = e.data ?? {};
  const q = e.questionNo ? `Q${e.questionNo}` : "";
  const away = e.durationMs != null ? span(e.durationMs / 1000) : null;
  switch (e.type) {
    case "started":
      return { icon: PlayCircle, text: `Started the test${d.test ? `: ${d.test}` : ""} · ${d.questions ?? "?"} questions, ${d.durationMinutes ?? "?"} min · ${d.paidWith === "package" ? "from package" : "free test"}`, tone: "bg-success-50 text-success-700" };
    case "opened":
      return { icon: d.resumed ? RotateCcw : Eye, text: d.resumed ? `Reopened / refreshed the test page (on ${q}, ${d.answered ?? 0} answered)` : "Opened the test page", tone: "bg-primary-50 text-primary-700" };
    case "answer_select":
      return { icon: MousePointerClick, text: `${q}: chose option ${d.option}${d.previous ? ` (changed from ${d.previous})` : ""}${d.via === "keyboard" ? " · keyboard" : ""}`, tone: "bg-navy-50 text-navy-700" };
    case "answer_clear":
      return { icon: Eraser, text: `${q}: cleared the answer${d.previous ? ` (was ${d.previous})` : ""}`, tone: "bg-navy-50 text-navy-600" };
    case "mark":
      return { icon: Bookmark, text: `${q}: marked for review`, tone: "bg-review-50 text-review-700" };
    case "unmark":
      return { icon: BookmarkX, text: `${q}: removed the review mark`, tone: "bg-navy-50 text-navy-600" };
    case "navigate":
      return { icon: MoveRight, text: `Moved Q${d.from} → Q${d.to} (${VIA[String(d.via)] ?? d.via})`, tone: "bg-navy-50 text-navy-500" };
    case "palette_open":
      return { icon: Grid3X3, text: "Opened the question list", tone: "bg-navy-50 text-navy-500" };
    case "submit_dialog_open":
      return { icon: Send, text: `Opened “Submit your test?” from ${VIA[String(d.via)] ?? d.via} · ${d.answered} answered, ${d.unanswered} unanswered, ${d.marked} for review`, tone: "bg-accent-50 text-royal-700" };
    case "submit_dialog_cancel":
      return { icon: X, text: "Closed the submit box (Keep working)", tone: "bg-navy-50 text-navy-600" };
    case "submit_confirm":
      return { icon: Send, text: `Clicked “Submit now” with ${span(Number(d.secondsLeft ?? 0))} left`, tone: "bg-accent-50 text-royal-700" };
    case "tab_hidden":
      return { icon: EyeOff, text: `Switched to another tab / app or minimised${q ? ` (on ${q})` : ""}`, tone: "bg-danger-50 text-danger-700" };
    case "tab_visible":
      return { icon: Eye, text: `Came back to the test${away ? ` after ${away} away` : ""}`, tone: "bg-warning-50 text-warning-700" };
    case "window_blur":
      return { icon: EyeOff, text: "Another window or app came on top of the test", tone: "bg-danger-50 text-danger-700" };
    case "window_focus":
      return { icon: Eye, text: `Clicked back into the test${away ? ` after ${away}` : ""}`, tone: "bg-warning-50 text-warning-700" };
    case "fullscreen_exit":
      return { icon: Minimize, text: "Exited full screen", tone: "bg-danger-50 text-danger-700" };
    case "fullscreen_enter":
      return { icon: Maximize, text: `Entered full screen${away ? ` (was out for ${away})` : ""}`, tone: "bg-success-50 text-success-700" };
    case "warning_shown":
      return { icon: AlertTriangle, text: `Warning ${d.warning} of ${d.max} shown: student ${how(d.how)}`, tone: "bg-warning-50 text-warning-700" };
    case "warning":
      return { icon: AlertTriangle, text: `Warning counted by the server (${d.count} of ${d.max} used)`, tone: "bg-warning-50 text-warning-700" };
    case "left_submit":
      return { icon: Ban, text: `No warnings left: student ${how(d.how)} again, test is being submitted`, tone: "bg-danger-50 text-danger-700" };
    case "copy":
      return { icon: ClipboardCopy, text: "Tried to copy text", tone: "bg-danger-50 text-danger-700" };
    case "paste":
      return { icon: ClipboardCopy, text: "Tried to paste", tone: "bg-danger-50 text-danger-700" };
    case "right_click":
      return { icon: MousePointerClick, text: "Right-clicked", tone: "bg-warning-50 text-warning-700" };
    case "offline":
      return { icon: WifiOff, text: "Internet went off", tone: "bg-warning-50 text-warning-700" };
    case "online":
      return { icon: Wifi, text: `Internet back${away ? ` after ${away}` : ""}`, tone: "bg-success-50 text-success-700" };
    case "time_up":
      return { icon: Clock, text: "Time ran out on the student's screen", tone: "bg-warning-50 text-warning-700" };
    case "other_device":
      return { icon: MonitorSmartphone, text: "Test was open on another device (answers blocked here)", tone: "bg-warning-50 text-warning-700" };
    case "device_switched":
      return { icon: MonitorSmartphone, text: "Moved the test to this device (“Continue on this device”)", tone: "bg-warning-50 text-warning-700" };
    case "page_close":
      return { icon: LogOut, text: "Closed or reloaded the test page", tone: "bg-warning-50 text-warning-700" };
    case "submitted":
      return { icon: CheckCircle2, text: `Test submitted by the student · ${d.answered} answered, ${d.unanswered} unanswered · score ${d.score}`, tone: "bg-success-50 text-success-700" };
    case "auto_submitted":
      return {
        icon: Flag,
        text: `Test auto-submitted: ${d.reason === "left_window" ? "left the screen with no warnings left" : "time up"} · ${d.answered} answered, ${d.unanswered} unanswered · score ${d.score}`,
        tone: "bg-danger-50 text-danger-700",
      };
    default:
      return { icon: Circle, text: e.type.replace(/_/g, " "), tone: "bg-navy-50 text-navy-600" };
  }
}

/** Events that point to the student leaving the test or trying to copy. */
export const RISKY = new Set(["tab_hidden", "window_blur", "fullscreen_exit", "warning", "warning_shown", "left_submit", "copy", "paste", "auto_submitted", "other_device", "device_switched"]);
