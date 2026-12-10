import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ChevronRight, Compass, FileText, GraduationCap, Trophy } from "lucide-react";
import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { PageHero } from "@/components/landing/TestsPageParts";
import { JsonLd } from "@/components/common/JsonLd";
import { breadcrumbJsonLd, EXAM_SEO_MAP, fetchCatalog, getClassSeo, pageMetadata, pageUrl, webPageJsonLd } from "@/utils/seo";
import { CLASSES_PATH, catalogItemPath, ENTRANCE_PATH } from "@/utils/catalogPaths";
import { LANDING_PAGES } from "@/utils/sitePages";

export const revalidate = 3600;

const SITEMAP_TITLE = "HTML Sitemap — All Classes, Entrance Exams & Pages";
const SITEMAP_DESC =
  "Browse every public page on SkillSphere in one place: online practice tests for Classes 1 to 12, NEET, JEE Main, JEE Advanced, BITSAT, CUET, pricing, FAQ and support.";

export const metadata: Metadata = pageMetadata({
  title: SITEMAP_TITLE,
  description: SITEMAP_DESC,
  keywords: ["SkillSphere sitemap", "online mock tests list", "Class 1 to 12 tests links", "NEET JEE BITSAT CUET links"],
  path: "/site-map",
});

export default async function SitemapPage() {
  const catalog = await fetchCatalog();

  const classes = catalog?.classes ?? Array.from({ length: 12 }, (_, i) => ({ slug: `class-${i + 1}`, name: `Class ${i + 1}`, level: i + 1, stage: "", subjectCount: 0 }));
  const exams = catalog?.exams ?? [
    { slug: "neet", name: "NEET UG", shortName: "NEET", subjectCount: 0 },
    { slug: "jee-main", name: "JEE Main", shortName: "JEE Main", subjectCount: 0 },
    { slug: "jee-advanced", name: "JEE Advanced", shortName: "JEE Advanced", subjectCount: 0 },
    { slug: "cuet", name: "CUET UG", shortName: "CUET", subjectCount: 0 },
    { slug: "bitsat", name: "BITSAT", shortName: "BITSAT", subjectCount: 0 },
  ];

  const classLinks = [...classes].sort((a, b) => a.level - b.level).map((c) => ({ label: c.name, href: catalogItemPath("class", c.slug), level: c.level, stage: c.stage, subjects: c.subjectCount }));
  // Classes grouped by stage (Primary, Middle school …) in class order; one group if stages are unknown.
  const stages = classLinks.reduce<{ name: string; items: typeof classLinks }[]>((acc, c) => {
    const name = c.stage || "Classes";
    const last = acc[acc.length - 1];
    if (last && last.name === name) last.items.push(c);
    else acc.push({ name, items: [c] });
    return acc;
  }, []);

  const groups = [
    {
      title: "Entrance Exams",
      icon: Trophy,
      description: "Topic tests and practice tests for every competitive exam.",
      links: exams.map((e) => ({ label: e.shortName, href: catalogItemPath("entrance", e.slug) })),
    },
    {
      title: "Platform",
      icon: Compass,
      description: "Overview, courses and ways to reach our team.",
      links: [
        { label: "Home", href: "/" },
        { label: "Explore Courses", href: LANDING_PAGES.courses },
        { label: "How It Works", href: LANDING_PAGES.howItWorks },
        { label: "Pricing", href: LANDING_PAGES.pricing },
        { label: "About", href: LANDING_PAGES.about },
        { label: "All School Classes", href: CLASSES_PATH },
        { label: "All Entrance Exams", href: ENTRANCE_PATH },
        { label: "Contact Us", href: LANDING_PAGES.contact },
      ],
    },
    {
      title: "Legal & Policies",
      icon: FileText,
      description: "Privacy, platform rules, payments and refund policies.",
      links: [
        { label: "Privacy Policy", href: "/privacy" },
        { label: "Terms of Use", href: "/terms" },
        { label: "Refund Policy", href: "/refund-policy" },
        { label: "XML Sitemap", href: "/sitemap.xml" },
      ],
    },
  ];

  const allNavItems = [...classLinks, ...groups.flatMap((g) => g.links)].filter((l) => !l.href.endsWith(".xml"));
  const schema = webPageJsonLd({
    name: `${SITEMAP_TITLE} · SkillSphere`,
    description: SITEMAP_DESC,
    path: "/site-map",
    type: "CollectionPage",
    extra: {
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: allNavItems.length,
        itemListElement: allNavItems.map((l, idx) => ({
          "@type": "SiteNavigationElement",
          position: idx + 1,
          name: l.label,
          url: pageUrl(l.href),
        })),
      },
    },
  });

  const crumbs = breadcrumbJsonLd([
    { name: "Home", path: "/" },
    { name: "Sitemap", path: "/site-map" },
  ]);

  return (
    <>
      <JsonLd data={schema} />
      <JsonLd data={crumbs} />
      <Navbar />
      <main id="main">
        <PageHero
          crumbs={[{ label: "Home", href: "/" }, { label: "Sitemap" }]}
          eyebrow="Directory"
          title="SkillSphere Sitemap"
          description="Every class, competitive entrance exam, and help page organised cleanly so students and parents can jump straight to any test."
        />

        <section className="py-14 sm:py-16">
          <div className="container space-y-6">
            {/* School classes: full width, tiles grouped by stage. */}
            <nav aria-label="School Classes" className="rounded-2xl border border-navy-100 bg-white p-6 shadow-card sm:p-7">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="icon-chip grid h-11 w-11 shrink-0 place-items-center rounded-xl">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <div>
                    <h2 className="flex items-center gap-2 font-display text-lg font-bold text-navy-900">
                      School Classes
                      <span className="rounded-full bg-navy-50 px-2 py-0.5 text-xs font-semibold text-navy-600">{classLinks.length}</span>
                    </h2>
                    <p className="mt-0.5 text-sm text-navy-500">Chapter-wise MCQ tests for CBSE, ICSE and State boards.</p>
                  </div>
                </div>
                <Link
                  href={CLASSES_PATH}
                  title="Class 1 to 12 Online Practice Tests — CBSE, ICSE & State Boards"
                  aria-label="Browse all school classes 1 to 12 tests"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:text-[#1C2541]"
                >
                  All classes <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-6 space-y-5">
                {stages.map((stage) => (
                  <div key={stage.name}>
                    {stages.length > 1 && <p className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-navy-400">{stage.name}</p>}
                    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                      {stage.items.map((c) => (
                        <li key={c.href}>
                          <Link
                            href={c.href}
                            title={getClassSeo(c.href.split("/").pop() ?? "", c.label, stage.name, c.subjects).tooltip}
                            aria-label={`${c.label} online practice tests`}
                            className="group flex items-center gap-2.5 rounded-xl border border-navy-100 px-2.5 py-2.5 transition hover:border-accent-400 hover:shadow-soft sm:gap-3 sm:px-3"
                          >
                            <span className="grid h-8 w-8 shrink-0 max-[359px]:hidden sm:h-9 sm:w-9 place-items-center rounded-lg bg-navy-50 font-display text-sm font-bold tabular-nums text-navy-700 transition group-hover:bg-accent-400 group-hover:text-white">
                              {c.level}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-navy-900">{c.label}</span>
                              {c.subjects > 0 && <span className="block whitespace-nowrap text-xs text-navy-400">{`${c.subjects} ${c.subjects === 1 ? "subject" : "subjects"}`}</span>}
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </nav>

            {/* Exams, platform and legal: three even cards. */}
            <div className="grid gap-6 md:grid-cols-3">
              {groups.map((group) => (
                <nav key={group.title} aria-label={group.title} className="flex flex-col rounded-2xl border border-navy-100 bg-white p-6 shadow-card">
                  <div className="flex items-center gap-3">
                    <span className="icon-chip grid h-10 w-10 shrink-0 place-items-center rounded-xl">
                      <group.icon className="h-5 w-5" />
                    </span>
                    <h2 className="font-display text-lg font-bold text-navy-900">{group.title}</h2>
                  </div>
                  <p className="mt-2 text-sm text-navy-500">{group.description}</p>
                  <ul className="mt-4 divide-y divide-navy-100 border-t border-navy-100">
                    {group.links.map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          title={
                            item.href.startsWith(`${ENTRANCE_PATH}/`)
                              ? (EXAM_SEO_MAP[item.href.split("/").pop() ?? ""]?.tooltip ?? `${item.label} Free Mock Tests — SkillSphere`)
                              : `${item.label} — SkillSphere Adaptive Online Test Portal`
                          }
                          aria-label={`${item.label} — SkillSphere`}
                          className="group -mx-2 flex items-center justify-between rounded-lg px-2 py-2.5 text-sm font-medium text-navy-700 transition-colors hover:bg-navy-50 hover:text-[#1C2541]"
                        >
                          {item.label}
                          <ChevronRight className="h-4 w-4 text-navy-300 transition group-hover:translate-x-0.5 group-hover:text-[#1C2541]" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
