/**
 * The public site's own pages, one per main-menu item (the home page still has a short version of each).
 * A plain module (not "use client") so server pages, the sitemap and client components can all import it.
 */
export const LANDING_PAGES = {
  courses: "/courses",
  howItWorks: "/how-it-works",
  pricing: "/pricing",
  about: "/about",
  contact: "/contact",
} as const;
