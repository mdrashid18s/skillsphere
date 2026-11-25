import type { UserRole } from "@/types/auth";

/**
 * Permission map mirrored from backend/config/permissions.php.
 * The backend is the authority; the frontend uses this only to hide UI.
 */
export type Permission =
  | "analytics.view"
  | "students.manage"
  | "results.view"
  | "subscriptions.manage"
  | "catalog.manage"
  | "questions.manage"
  | "questions.import"
  | "adaptive.manage"
  | "skill.configure"
  | "tests.configure"
  | "audit.view";

const MAP: Record<UserRole, Permission[]> = {
  student: [],
  content_manager: ["analytics.view", "catalog.manage", "questions.manage", "questions.import"],
  super_admin: [
    "analytics.view",
    "students.manage",
    "results.view",
    "subscriptions.manage",
    "catalog.manage",
    "questions.manage",
    "questions.import",
    "adaptive.manage",
    "skill.configure",
    "tests.configure",
    "audit.view",
  ],
};

export function can(role: UserRole | undefined, p: Permission): boolean {
  return !!role && MAP[role].includes(p);
}