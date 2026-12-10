import { notFound } from "next/navigation";
import { JsonLd } from "@/components/common/JsonLd";
import { breadcrumbJsonLd, courseJsonLd, EXAM_SEO_MAP, fetchOwnerDetail, getClassSeo, webPageJsonLd } from "@/utils/seo";
import { catalogItemPath, catalogListPath } from "@/utils/catalogPaths";
import OwnerDetailClient from "./OwnerDetailClient";

export const revalidate = 300;

/** SSR entry for /classes/{slug} and /tests/entrance/{slug} so crawlers index full H1, syllabus & non-duplicated JSON-LD. */
export default async function OwnerDetailPage({
  params,
}: {
  params: Promise<{ category: string; slug: string }>;
}) {
  const { category, slug } = await params;
  if (category !== "class" && category !== "entrance") notFound();

  const initialData = await fetchOwnerDetail(category, slug);
  const free = initialData?.freeTestLimit ?? 5;
  const path = catalogItemPath(category, slug);
  const isEntrance = category === "entrance";
  const label = initialData?.owner.shortName ?? (isEntrance ? slug.toUpperCase() : slug.replace(/-/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase()));
  const seoExam = isEntrance ? EXAM_SEO_MAP[slug] : undefined;
  const description = isEntrance
    ? (seoExam?.description ?? initialData?.owner.description ?? `Free online mock tests and topic-wise practice for ${label} on SkillSphere.`)
    : getClassSeo(slug, label, "", initialData?.subjects.length ?? 0, free).description;

  const crumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: isEntrance ? "Entrance Exams" : "Classes", path: catalogListPath(category) },
    { name: label, path },
  ]);

  const pageSchema = webPageJsonLd({
    name: `${label} Online Practice Tests · SkillSphere`,
    description,
    path,
  });

  const courseSchema = courseJsonLd({
    name: `${label} Online Practice Test Series`,
    description,
    path,
    educationalLevel: isEntrance ? "Competitive Entrance Exam" : label,
    freeTests: free,
  });

  return (
    <>
      <JsonLd data={pageSchema} />
      <JsonLd data={crumbs} />
      <JsonLd data={courseSchema} />
      <OwnerDetailClient category={category} slug={slug} initialData={initialData} />
    </>
  );
}
