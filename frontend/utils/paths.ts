/**
 * The folder the website lives in on the server (e.g. "/skillsphere"), set by the static build
 * (deploy/make-build.ps1 → NEXT_PUBLIC_BASE_PATH). Empty when it runs at the domain root (dev server).
 *
 * Next.js adds it by itself to <Link>, router.push and its own files. Everything else that names a
 * page or a picture in /public by its address (an <img src>, window.location, a metadata icon) goes
 * through withBase().
 */
export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH ?? "").replace(/\/+$/, "");

/** "/logo.png" → "/skillsphere/logo.png". Full URLs ("https://…", "//cdn…", "data:…") are left alone. */
export function withBase(path: string): string;
export function withBase(path: string | null | undefined): string | null | undefined;
export function withBase(path: string | null | undefined): string | null | undefined {
  if (!path || !BASE_PATH) return path;
  if (!path.startsWith("/") || path.startsWith("//")) return path;
  if (path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) return path;
  return `${BASE_PATH}${path}`;
}

/** "/skillsphere/dashboard" → "/dashboard": the page's own address, without the folder. */
export function stripBase(pathname: string): string {
  if (!BASE_PATH) return pathname;
  if (pathname === BASE_PATH) return "/";
  return pathname.startsWith(`${BASE_PATH}/`) ? pathname.slice(BASE_PATH.length) : pathname;
}

/** An address as the app compares it: without the folder and without a trailing slash ("/dashboard/tests"). */
export function normalizePath(pathname: string): string {
  const path = stripBase(pathname);
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}