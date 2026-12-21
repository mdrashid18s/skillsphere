import type { Profile } from "@/types/auth";

/**
 * The website runs as three sites from this one project: the main site (localhost / the bare domain,
 * the entry point), the Classes site and the Entrance site (their own sub-domains, set in .env.local as
 * NEXT_PUBLIC_CLASS_ORIGIN / NEXT_PUBLIC_ENTRANCE_ORIGIN, see SUBDOMAIN_SETUP.md). All three use the same
 * API and accounts. With the two addresses not set, everything works as one site, as before.
 *
 * The API tells the sites apart by the browser's Origin header (backend App\Support\Section), so the
 * pages send nothing extra.
 */
export type Section = "class" | "entrance";

const ORIGINS: Record<Section, string> = {
  class: (process.env.NEXT_PUBLIC_CLASS_ORIGIN ?? "").replace(/\/$/, ""),
  entrance: (process.env.NEXT_PUBLIC_ENTRANCE_ORIGIN ?? "").replace(/\/$/, ""),
};

/** True when the two section sites are set up. */
export const SECTION_SITES = !!(ORIGINS.class && ORIGINS.entrance);

/** "http://class.skillsphere.test:3000" (no trailing slash). */
export function sectionOrigin(section: Section): string {
  return ORIGINS[section];
}

const hostOf = (origin: string): string => {
  try {
    return new URL(origin).hostname.toLowerCase();
  } catch {
    return "";
  }
};

/** The section a host name ("class.skillsphere.test", with or without a port) belongs to, or null (the main site). */
export function sectionForHost(host: string | null | undefined): Section | null {
  if (!SECTION_SITES || !host) return null;
  const name = host.split(":")[0].toLowerCase();
  if (name === hostOf(ORIGINS.class)) return "class";
  if (name === hostOf(ORIGINS.entrance)) return "entrance";
  return null;
}

/** The section this page is on (null on the main site and during server rendering). */
export function currentSection(): Section | null {
  return typeof window === "undefined" ? null : sectionForHost(window.location.host);
}

/**
 * A tiny script for the page's <head>: marks <html data-section="class|entrance"> before the first
 * paint, so CSS hides the other section's parts ([data-only="…"], see globals.css) without a flash.
 * Empty when the section sites are not set up.
 */
export function sectionMarkScript(): string {
  if (!SECTION_SITES) return "";
  const hosts = JSON.stringify({ class: hostOf(ORIGINS.class), entrance: hostOf(ORIGINS.entrance) });
  return `(function(){try{var h=location.hostname.toLowerCase(),m=${hosts};for(var k in m){if(m[k]===h)document.documentElement.setAttribute("data-section",k)}}catch(e){}})();`;
}

/** Display name of a section. */
export const SECTION_NAME: Record<Section, string> = { class: "Classes", entrance: "Entrance" };

/**
 * The section a student belongs to: the course they switched to or signed up on (activeTrack), else
 * the class or exam in their profile. Null when nothing is chosen yet (they pick in onboarding).
 */
export function sectionForProfile(profile: Pick<Profile, "activeTrack" | "currentClass" | "targetExam"> | null | undefined): Section | null {
  if (!profile) return null;
  if (profile.activeTrack === "class") return "class";
  if (profile.activeTrack === "exam") return "entrance";
  if (profile.currentClass) return "class";
  if (profile.targetExam) return "entrance";
  return null;
}

/** Does a student have the course this section needs (a class on Classes, an exam on Entrance)? */
export function hasCourseFor(section: Section, profile: Pick<Profile, "currentClass" | "targetExam"> | null | undefined): boolean {
  return section === "class" ? !!profile?.currentClass : !!profile?.targetExam;
}

/**
 * The course name to show from the profile alone (before the API answers, or with no tests yet): on the
 * Classes site the class, on the Entrance site the exam, on the main site the class, else the exam.
 */
export function profileCourseName(profile: Pick<Profile, "currentClass" | "targetExam"> | null | undefined, section: Section | null): string | null {
  const cls = profile?.currentClass ? `Class ${profile.currentClass}` : null;
  const exam = profile?.targetExam ?? null;
  if (section === "class") return cls;
  if (section === "entrance") return exam;
  return cls ?? exam;
}

/** The section of a catalog / test-start path, or null for a shared page (account, profile, home…). */
export function sectionForPath(pathname: string, search = ""): Section | null {
  if (pathname === "/classes" || pathname.startsWith("/classes/") || pathname === "/tests/class" || pathname.startsWith("/tests/class/")) return "class";
  if (pathname === "/tests/entrance" || pathname.startsWith("/tests/entrance/")) return "entrance";
  if (pathname === "/test/start") {
    const category = new URLSearchParams(search).get("category");
    if (category === "class" || category === "entrance") return category;
  }
  return null;
}
