import { API_BASE_URL } from "./config";

/** Public site address used in sitemap / canonical links. Set NEXT_PUBLIC_SITE_URL when deploying. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

interface CatalogLite {
  freeTestLimit: number;
  rules: { totalQuestions: number; durationMinutes: number };
  classes: { slug: string; name: string; level: number; stage: string; subjectCount: number }[];
  exams: { slug: string; name: string; shortName: string; description?: string | null; subjectCount: number }[];
}

/** Server-side read of the public catalog for metadata and the sitemap. Fresh every 5 minutes; null if the API is down. */
export async function fetchCatalog(): Promise<CatalogLite | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/public/catalog`, { next: { revalidate: 300 }, headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    return (await res.json()).data as CatalogLite;
  } catch {
    return null;
  }
}
