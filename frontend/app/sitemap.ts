import type { MetadataRoute } from "next";
import { fetchCatalog, SITE_URL } from "@/utils/seo";

export const revalidate = 3600;

/** Home, sign-up, the two test lists and one page per class and exam (from the database). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const catalog = await fetchCatalog();
  const page = (path: string, priority: number, changeFrequency: "daily" | "weekly" | "monthly" = "weekly") => ({ url: `${SITE_URL}${path}`, lastModified: now, changeFrequency, priority });

  return [
    page("/", 1, "daily"),
    page("/tests/entrance", 0.9),
    page("/tests/class", 0.9),
    page("/signup", 0.6, "monthly"),
    page("/signin", 0.3, "monthly"),
    ...(catalog?.exams ?? []).map((e) => page(`/tests/entrance/${e.slug}`, 0.8)),
    ...(catalog?.classes ?? []).map((c) => page(`/tests/class/${c.slug}`, 0.7)),
  ];
}
