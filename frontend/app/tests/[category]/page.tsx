import { notFound } from "next/navigation";
import { JsonLd } from "@/components/common/JsonLd";
import { breadcrumbJsonLd, fetchCatalog, pageUrl, webPageJsonLd } from "@/utils/seo";
import { catalogItemPath, catalogListPath } from "@/utils/catalogPaths";
import TestsCategoryClient from "./TestsCategoryClient";

export const revalidate = 300;

/** SSR entry for /classes and /tests/entrance so Googlebot gets full rendered HTML and clean schemas. */
export default async function TestsCategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category } = await params;
  if (category !== "class" && category !== "entrance") notFound();

  const initialData = await fetchCatalog();
  const isEntrance = category === "entrance";
  const path = catalogListPath(category);
  const label = isEntrance ? "Entrance Exams" : "Classes";
  const items = isEntrance
    ? (initialData?.exams ?? []).map((e, i) => ({ "@type": "ListItem", position: i + 1, name: e.shortName, url: pageUrl(catalogItemPath("entrance", e.slug)) }))
    : (initialData?.classes ?? []).map((cls, i) => ({ "@type": "ListItem", position: i + 1, name: cls.name, url: pageUrl(catalogItemPath("class", cls.slug)) }));

  const pageSchema = webPageJsonLd({
    name: `${label} · SkillSphere`,
    description: isEntrance
      ? "Full-pattern online mock tests for NEET, JEE Main, JEE Advanced, BITSAT and CUET."
      : "Chapter-wise and topic-wise online practice tests for Class 1 to 12.",
    path,
    type: "CollectionPage",
    extra: items.length ? { mainEntity: { "@type": "ItemList", numberOfItems: items.length, itemListElement: items } } : {},
  });

  const crumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: label, path },
  ]);

  return (
    <>
      <JsonLd data={pageSchema} />
      <JsonLd data={crumbs} />
      <TestsCategoryClient category={category} initialData={initialData} />
    </>
  );
}
