import { redirect } from "next/navigation";

type Query = Record<string, string | string[] | undefined>;

/**
 * The old /signin, /signup, /verify-email and /forgot-password pages: auth now happens in the
 * pop-up, so these addresses open it on the home page (keeping where to go next, the email and
 * any referral code).
 */
export function redirectToAuth(view: "signin" | "signup" | "verify" | "forgot", query: Query, keep: string[]): never {
  const q = new URLSearchParams({ auth: view });
  for (const k of keep) {
    const v = query[k];
    if (typeof v === "string" && v) q.set(k, v);
  }
  redirect(`/?${q.toString()}`);
}
