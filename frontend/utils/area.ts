import { withBase } from "@/utils/paths";
/**
 * Every role uses the same addresses: /dashboard/… shows the admin panel to staff and the student
 * portal to students. The role is never in the URL; this cookie (set from the signed-in user) tells
 * middleware.ts which screens to serve. It only picks the screens: every API call is still checked
 * by the backend, so a hand-made cookie shows nothing it should not.
 */
export const AREA_COOKIE = "ss_area";

/** Staff (super admin, reviewer, content manager, …) see the admin panel; students the portal. */
export const isStaffRole = (role: string | null | undefined): boolean => !!role && role !== "student";

/** Remember which screens /dashboard should show for the signed-in user (cleared when signed out). */
export function setAreaCookie(role: string | null | undefined): void {
  if (typeof document === "undefined") return;
  document.cookie = isStaffRole(role)
    ? `${AREA_COOKIE}=admin; path=/; max-age=31536000; samesite=lax`
    : `${AREA_COOKIE}=; path=/; max-age=0; samesite=lax`;
}

/**
 * "1" while someone is signed in on this site. Only a hint for middleware.ts: a link to the Classes /
 * Entrance site then goes through /handoff/open, which carries the sign-in over. It grants nothing.
 */
export const SIGNED_IN_COOKIE = "ss_in";

export function setSignedInCookie(signedIn: boolean): void {
  if (typeof document === "undefined") return;
  document.cookie = `${SIGNED_IN_COOKIE}=${signedIn ? "1" : ""}; path=/; max-age=${signedIn ? 31536000 : 0}; samesite=lax`;
}

/** True when this browser is showing the admin panel at /dashboard/…. */
export function inAdminArea(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split("; ").includes(`${AREA_COOKIE}=admin`);
}

/** The student portal's own pages under /dashboard (anything else there belongs to the admin panel). */
const STUDENT_DASHBOARD = ["performance", "settings", "tests", "topic-mastery"];

/** Whether a path is one of the student's pages (so a student may be sent back to it after signing in). */
export function isStudentPath(path: string): boolean {
  const p = path.split(/[?#]/)[0];
  if (p !== "/dashboard" && !p.startsWith("/dashboard/")) return true;
  const first = p.split("/")[2];
  return !first || STUDENT_DASHBOARD.includes(first);
}

/**
 * Open a /dashboard address with a full page load, so middleware serves the screens for the role
 * that is signed in now (a client-side move could reuse the other role's page from the router cache).
 * Reloads at most once in a few seconds, so a browser that blocks cookies never loops.
 */
export function openArea(url: string): void {
  try {
    const last = Number(sessionStorage.getItem("ss_area_reload") ?? 0);
    if (Date.now() - last < 4000) return;
    sessionStorage.setItem("ss_area_reload", String(Date.now()));
  } catch {
    /* private mode: still reload once */
  }
  window.location.replace(withBase(url));
}
