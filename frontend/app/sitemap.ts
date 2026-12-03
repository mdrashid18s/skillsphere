import type { MetadataRoute } from "next";
import { fetchCatalog, pageUrl } from "@/utils/seo";

export const revalidate = 3600;

const FALLBACK_EXAM_SLUGS = ["neet", "jee-main", "jee-advanced", "cuet", "bitsat"];
const FALLBACK_CLASS_SLUGS = Array.from({ length: 12 }, (_, i) => `class-${i + 1}`);

/** Dynamic XML sitemap built from the live catalog (with safe fallback slugs if the API is temporarily unreachable). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const catalog = await fetchCatalog();

  const examSlugs = catalog?.exams?.length ? catalog.exams.map((e) => e.slug) : FALLBACK_EXAM_SLUGS;
  const classSlugs = catalog?.classes?.length ? catalog.classes.map((c) => c.slug) : FALLBACK_CLASS_SLUGS;

  const entry = (path: string, priority: number, changeFrequency: "daily" | "weekly" | "monthly" = "weekly") => ({
    url: pageUrl(path),
    lastModified: now,
    changeFrequency,
    priority,
  });

  return [
    entry("/", 1.0, "daily"),
    entry("/tests/entrance", 0.9, "weekly"),
    entry("/tests/class", 0.9, "weekly"),
    ...examSlugs.map((slug) => entry(`/tests/entrance/${slug}`, 0.85, "weekly")),
    ...classSlugs.map((slug) => entry(`/tests/class/${slug}`, 0.8, "weekly")),
    entry("/contact", 0.5, "monthly"),
    entry("/site-map", 0.4, "weekly"),
    entry("/privacy", 0.2, "monthly"),
    entry("/terms", 0.2, "monthly"),
    entry("/refund-policy", 0.2, "monthly"),
  ];
}
