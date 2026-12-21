import { http, tokenStore } from "@/services/http";
import type { AuthSession } from "@/types/auth";
import { sectionOrigin, type Section } from "@/utils/sectionSites";

/** Longer than the usual 15 s: giving up early would open the other site signed out. */
const PATIENT_MS = 40_000;

/**
 * Moving between the main site and the Classes / Entrance sites. Each site has its own address and so
 * its own sign-in; a signed-in user is carried over with a one-time code (works once, for one site,
 * for two minutes) instead of signing in again. See backend SectionHandoffController.
 */
export const handoffService = {
  /** POST /auth/handoff — a one-time code for that site. */
  create: (section: Section) => http.post<{ code: string; expiresIn: number }>("/auth/handoff", { section }, { timeout: PATIENT_MS }),
  /** POST /auth/handoff/redeem — this site's own sign-in for the code. */
  redeem: (code: string) => http.post<AuthSession>("/auth/handoff/redeem", { code }, { anonymous: true, timeout: PATIENT_MS }),
};

/** A path on this site only ("/dashboard"), never another address. */
export function safePath(path: string | null | undefined): string {
  return path && path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\") ? path : "/";
}

/**
 * Open a page of the Classes or Entrance site. A signed-in user arrives signed in there; the code goes
 * in the address's #part, which the browser never sends to any server. The page it is called from is
 * replaced, so Back goes to the page before it and not into this step again.
 */
export async function openSection(section: Section, path = "/"): Promise<void> {
  const origin = sectionOrigin(section);
  if (!origin) return;
  const next = safePath(path);
  // Twice: one lost or slow answer must not cost the sign-in. Not signed in any more: open it signed out.
  for (let attempt = 0; attempt < 2 && tokenStore.get(); attempt++) {
    try {
      const { code } = await handoffService.create(section);
      window.location.replace(`${origin}/handoff#code=${encodeURIComponent(code)}&next=${encodeURIComponent(next)}`);
      return;
    } catch {
      /* try again, then open the page signed out */
    }
  }
  window.location.replace(origin + next);
}
