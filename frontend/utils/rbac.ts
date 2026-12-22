import type { User } from "@/types/auth";

/**
 * Admin access by section and action, mirrored from backend/config/permissions.php.
 * The signed-in member's map comes with the session (user.access); the backend is the authority —
 * the frontend uses it only to show / hide pages and buttons.
 */
export type Section =
  | "dashboard"
  | "review_dashboard"
  | "students"
  | "results"
  | "messages"
  | "announcements"
  | "badges"
  | "question_types"
  | "emails"
  | "revenue"
  | "plans"
  | "subscriptions"
  | "coupons"
  | "courses"
  | "catalog"
  | "content_health"
  | "tests"
  | "questions"
  | "import"
  | "review"
  | "reports"
  | "test_settings"
  | "adaptive"
  | "test_logs"
  | "activity"
  | "review_log"
  /** Super admin only: the team and everyone's access. */
  | "team";

export type Action = "view" | "add" | "update" | "delete";

/** "questions" (= view) or "questions.delete". */
export type Permission = Section | `${Section}.${Action}`;

export type AccessMap = Partial<Record<Section, Action[]>>;

export const ACTIONS: Action[] = ["view", "add", "update", "delete"];

export const ACTION_LABEL: Record<Action, string> = { view: "View", add: "Add", update: "Update", delete: "Delete" };

/** May this user do it? Any action in a section includes view. */
export function can(user: Pick<User, "role" | "access"> | null | undefined, p: Permission): boolean {
  if (!user || user.role === "student") return false;
  if (user.role === "super_admin") return true;
  const [section, action = "view"] = p.split(".") as [Section, Action?];
  const given = user.access?.[section] ?? [];
  return given.includes(action) || (action === "view" && given.length > 0);
}
