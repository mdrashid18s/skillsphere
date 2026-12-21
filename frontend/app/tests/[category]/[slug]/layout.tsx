import type { Metadata } from "next";
import { EXAM_SEO_MAP, fetchCatalog, getClassSeo, pageMetadata } from "@/utils/seo";
import { catalogItemPath } from "@/utils/catalogPaths";

/** Per class / per exam title, description, OG tags and canonical URL from the database. */
export async function generateMetadata({ params }: { params: Promise<{ category: string; slug: string }> }): Promise<Metadata> {
  const { category, slug } = await params;
  const c = await fetchCatalog();
  const free = c?.freeTestLimit ?? 5;
  const q = c?.rules.totalQuestions ?? 50;
  const m = c?.rules.durationMinutes ?? 60;
  const path = category === "class" || category === "entrance" ? catalogItemPath(category, slug) : `/tests/${category}/${slug}`;

  if (category === "entrance") {
    const e = c?.exams.find((x) => x.slug === slug);
    if (c && !e) return pageMetadata({ title: "Exam not found", path, noindex: true });
    const seo = EXAM_SEO_MAP[slug];
    const name = e?.shortName ?? slug.toUpperCase();
    const title = seo?.title ?? `${name} Free Mock Tests: Online Practice & Topic Analysis`;
    const description =
      seo?.description ??
      (e?.description
        ? `${e.description.trim().replace(/[.\s]*$/, ".")} Start with ${free} free ${name} mock tests: ${q} questions, ${m} minutes, step-by-step solutions and topic-wise analysis.`
        : `Practise for ${name} with ${free} free online mock tests: ${q} questions in ${m} minutes, real exam-style marking, detailed solutions and topic-wise performance analysis.`);
    return pageMetadata({
      title,
      description,
      keywords: seo?.keywords ?? [
        `${name} mock test`,
        `${name} free online test`,
        `${name} practice test series`,
        `${name} chapter wise MCQ`,
        `${name} online test SkillSphere`,
      ],
      path,
    });
  }

  if (category === "class") {
    const cls = c?.classes.find((x) => x.slug === slug);
    if (c && !cls) return pageMetadata({ title: "Class not found", path, noindex: true });
    const name = cls?.name ?? slug.replace(/-/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
    const seo = getClassSeo(slug, name, cls?.stage ?? "", cls?.subjectCount ?? 0, free, q, m);
    return pageMetadata({
      title: seo.title,
      description: seo.description,
      keywords: seo.keywords,
      path,
    });
  }

  return pageMetadata({ title: "Practice Tests", path, noindex: true });
}

/**
 * Static build (deploy/make-build.ps1): every class and exam page is built ahead from the catalog on
 * the build machine (BUILD_API_URL). A class or exam added later needs a new build to get its page.
 * The Node server renders them when asked.
 */
export async function generateStaticParams({ params }: { params: { category: string } }) {
  if (!process.env.STATIC_EXPORT) return [];
  const c = await fetchCatalog();
  const slugs = params.category === "entrance" ? (c?.exams ?? []).map((e) => e.slug) : params.category === "class" ? (c?.classes ?? []).map((x) => x.slug) : [];
  if (!slugs.length) throw new Error(`Static build: no ${params.category} pages - is the API at BUILD_API_URL running?`);
  return slugs.map((slug) => ({ slug }));
}

export default function TestsDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
