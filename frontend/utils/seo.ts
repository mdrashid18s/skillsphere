import type { Metadata } from "next";
import type { PublicCatalog, PublicOwnerDetail } from "@/services/publicCatalog.service";
import { API_BASE_URL } from "./config";
import { CLASSES_PATH } from "./catalogPaths";

export const SITE_NAME = "SkillSphere";
/** Public site address used in sitemap, canonical links, Open Graph and JSON-LD. Set NEXT_PUBLIC_SITE_URL when deploying. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
export const DEFAULT_IMAGE = `${SITE_URL}/opengraph-image`;
export const LOGO_URL = `${SITE_URL}/icon.png`;

export const DEFAULT_TITLE = "SkillSphere — Online Adaptive Mock Tests for Classes 1–12, NEET, JEE & BITSAT";
export const DEFAULT_DESCRIPTION =
  "India's adaptive online test portal for Class 1–12 (CBSE, ICSE & State boards) and competitive entrance exams (NEET, JEE Main, JEE Advanced, BITSAT, CUET). Practise free chapter-wise and full-length mock tests with detailed solutions and smart difficulty tracking.";

export const DEFAULT_KEYWORDS = [
  "SkillSphere",
  "online mock test India",
  "best adaptive online test platform India",
  "free mock test online with solutions",
  "NEET free online mock test",
  "NEET UG chapter wise MCQ practice",
  "JEE Main online test series",
  "JEE Advanced mock test papers",
  "BITSAT free online practice test",
  "CUET UG mock test online",
  "Class 1 to 12 online practice test",
  "CBSE chapter wise MCQ test",
  "ICSE online mock test",
  "Class 10 board exam practice test",
  "Class 12 PCM PCB online test",
  "topic wise adaptive mock test",
  "student performance analytics",
];

/** Dedicated per-exam SEO intelligence (titles, commercial descriptions, keyword clusters & rich tooltips). */
export const EXAM_SEO_MAP: Record<
  string,
  { title: string; description: string; keywords: string[]; tooltip: string }
> = {
  neet: {
    title: "NEET UG Free Mock Tests: NCERT Biology, Physics & Chemistry Practice",
    description:
      "Prepare for NEET UG with free NTA-pattern online mock tests across Physics, Chemistry, Botany & Zoology. 50 questions in 60 minutes, +4/-1 marking, detailed solutions & topic analytics.",
    keywords: [
      "NEET free mock test",
      "NEET UG online test series",
      "NEET chapter wise MCQ practice",
      "NEET NCERT biology mock test",
      "NEET physics chemistry test",
      "NTA pattern NEET practice paper",
      "SkillSphere NEET mock test",
    ],
    tooltip: "NEET UG Online Mock Tests — NTA +4/-1 Pattern, NCERT Biology, Physics & Chemistry Chapter Tests with Detailed Solutions",
  },
  "jee-main": {
    title: "JEE Main Free Mock Tests: Physics, Chemistry & Maths Test Series",
    description:
      "Crack JEE Main with free adaptive online mock tests covering Physics, Chemistry & Mathematics. Full NTA-style scoring (+4/-1), step-by-step solutions and speed/topic tracking.",
    keywords: [
      "JEE Main free mock test",
      "JEE Main online test series",
      "JEE Main PCM chapter wise test",
      "NTA JEE Main practice test",
      "JEE Main maths physics chemistry MCQ",
      "SkillSphere JEE Main test",
    ],
    tooltip: "JEE Main Online Mock Tests — NTA Pattern PCM Chapter & Topic Tests with Instant Solutions & Rank Tracking",
  },
  "jee-advanced": {
    title: "JEE Advanced Mock Tests: High-Difficulty IIT JEE PCM Practice",
    description:
      "Challenge yourself with JEE Advanced level Physics, Chemistry and Mathematics practice tests. Adaptive hard-tier problems, detailed analytical solutions and concept gap insights.",
    keywords: [
      "JEE Advanced mock test",
      "IIT JEE online practice test",
      "JEE Advanced physics chemistry maths",
      "hard level JEE PCM MCQ",
      "SkillSphere JEE Advanced",
    ],
    tooltip: "JEE Advanced Practice Series — Multi-Concept IIT-Level Physics, Chemistry & Mathematics Problems with Step-by-Step Solutions",
  },
  bitsat: {
    title: "BITSAT Free Mock Tests: PCM, English Proficiency & Logical Reasoning",
    description:
      "Practise for BITSAT with timed adaptive mock tests covering Physics, Chemistry, Mathematics, English Proficiency & Logical Reasoning with instant speed analysis.",
    keywords: [
      "BITSAT free mock test",
      "BITSAT online practice test series",
      "BITSAT English and logical reasoning test",
      "BITS Pilani entrance practice",
      "SkillSphere BITSAT mock test",
    ],
    tooltip: "BITSAT Mock Test Series — Physics, Chemistry, Maths + English Proficiency & Logical Reasoning Timed Practice",
  },
  cuet: {
    title: "CUET UG Free Mock Tests: Domain Subjects & General Test Practice",
    description:
      "Score higher in CUET UG with chapter-wise and mock online tests for Science, Commerce, Humanities & General Test. Instant answers, solutions and adaptive practice.",
    keywords: [
      "CUET UG free mock test",
      "CUET online practice test",
      "CUET domain subjects MCQ",
      "Central University entrance test practice",
      "SkillSphere CUET mock test",
    ],
    tooltip: "CUET UG Practice Tests — NCERT Domain Subjects & General Aptitude Tests with Instant Results & Solutions",
  },
};

/** Build consistent SEO titles, descriptions, keywords and rich hover tooltips for Class 1–12. */
export function getClassSeo(
  slug: string,
  name: string,
  stage: string,
  subjectCount: number,
  freeTests = 5,
  questions = 50,
  minutes = 60
) {
  const boardNote = stage ? `${stage} · CBSE, ICSE & State Boards` : "CBSE, ICSE & State Boards";
  return {
    title: `${name} Free Online Practice Tests: Chapter & Topic Wise MCQ`,
    description: `Practise ${name} (${boardNote}) across ${subjectCount || "all"} subjects with chapter-wise and topic-wise online tests. Start with ${freeTests} free tests (${questions} Qs, ${minutes} min), instant solutions & progress analytics.`,
    keywords: [
      `${name} online test`,
      `${name} MCQ practice test`,
      `${name} CBSE chapter wise test`,
      `${name} ICSE online mock test`,
      `${name} free practice test`,
      `SkillSphere ${name}`,
    ],
    tooltip: `${name} (${boardNote}) — Chapter-Wise & Topic-Wise Online Tests with ${freeTests} Free Tests & Step-by-Step Solutions`,
  };
}

export const NOINDEX_ROBOTS: Metadata["robots"] = {
  index: false,
  follow: false,
  googleBot: { index: false, follow: false },
};

export const INDEX_ROBOTS: Metadata["robots"] = {
  index: true,
  follow: true,
  googleBot: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
  },
};

export type CatalogLite = PublicCatalog;

/** Server-side reads. The static build (deploy/make-build.ps1) reads the API on the build machine: BUILD_API_URL. */
const SERVER_API_URL = (process.env.BUILD_API_URL || API_BASE_URL).replace(/\/+$/, "");

/** Server-side read of the full public catalog for SSR pages, metadata and sitemaps. Fresh every 5 minutes; null if API is down. */
export async function fetchCatalog(): Promise<PublicCatalog | null> {
  try {
    const res = await fetch(`${SERVER_API_URL}/public/catalog`, { next: { revalidate: 300 }, headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    return (await res.json()).data as PublicCatalog;
  } catch {
    return null;
  }
}

/** Server-side read of an individual class or entrance exam syllabus + free tests + plan for full SSR HTML. */
export async function fetchOwnerDetail(category: "class" | "entrance", slug: string): Promise<PublicOwnerDetail | null> {
  try {
    const res = await fetch(`${SERVER_API_URL}/public/catalog/${encodeURIComponent(category)}/${encodeURIComponent(slug)}`, {
      next: { revalidate: 300 },
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return (await res.json()).data as PublicOwnerDetail;
  } catch {
    return null;
  }
}

/** Canonical absolute URL matching SkillSphere's clean non-trailing-slash routing (root stays "/"). */
export function pageUrl(path = "/"): string {
  const [route, query] = path.split("?");
  const [cleanRoute, hash] = route.split("#");
  const normalized = cleanRoute === "/" || cleanRoute === "" ? "/" : `/${cleanRoute.replace(/^\/+|\/+$/g, "")}`;
  return `${SITE_URL}${normalized}${query ? `?${query}` : ""}${hash ? `#${hash}` : ""}`;
}

export interface PageMetadataInput {
  title?: string;
  description?: string;
  keywords?: string[];
  path?: string;
  image?: string;
  type?: "website" | "article";
  noindex?: boolean;
}

/** Build complete Next.js Metadata (title, description, keywords, canonical, robots, OpenGraph, Twitter). */
export function pageMetadata({
  title,
  description = DEFAULT_DESCRIPTION,
  keywords,
  path = "/",
  image,
  type = "website",
  noindex = false,
}: PageMetadataInput = {}): Metadata {
  const url = pageUrl(path);
  const imgUrl = image ? (image.startsWith("http") ? image : `${SITE_URL}/${image.replace(/^\/+/, "")}`) : DEFAULT_IMAGE;
  const resolvedTitle = title ? (title.includes(SITE_NAME) ? { absolute: title } : title) : DEFAULT_TITLE;
  const fullTitleText = title ? (title.includes(SITE_NAME) ? title : `${title} · ${SITE_NAME}`) : DEFAULT_TITLE;

  return {
    ...(title ? { title: resolvedTitle } : {}),
    description,
    ...(keywords?.length ? { keywords } : {}),
    alternates: { canonical: url },
    robots: noindex ? NOINDEX_ROBOTS : INDEX_ROBOTS,
    openGraph: {
      title: fullTitleText,
      description,
      url,
      siteName: SITE_NAME,
      locale: "en_IN",
      type,
      images: [{ url: imgUrl, width: 1200, height: 630, alt: fullTitleText }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitleText,
      description,
      images: [imgUrl],
    },
  };
}

/** Global Organization / EducationalOrganization JSON-LD schema. */
export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": ["EducationalOrganization", "Organization"],
    "@id": `${SITE_URL}/#organization`,
    name: SITE_NAME,
    alternateName: ["SkillSphere Online Test Portal", "SkillSphere Adaptive Mock Tests", "SkillSphere India"],
    url: `${SITE_URL}/`,
    logo: {
      "@type": "ImageObject",
      url: LOGO_URL,
      width: 512,
      height: 512,
    },
    image: DEFAULT_IMAGE,
    description: DEFAULT_DESCRIPTION,
    knowsAbout: [
      "Adaptive Online Testing",
      "CBSE Class 1 to 12 Chapter-Wise Practice Tests",
      "ICSE & State Board Online Mock Tests",
      "NEET UG Medical Entrance Mock Tests",
      "JEE Main Engineering Mock Test Series",
      "JEE Advanced Mock Papers",
      "BITSAT Online Practice Tests",
      "CUET Practice Test Preparation",
      "Student Topic-Wise Performance Analytics",
    ],
    areaServed: { "@type": "Country", name: "India" },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      url: pageUrl("/contact"),
      areaServed: "IN",
      availableLanguage: ["English", "Hindi"],
    },
  };
}

/** Global WebSite + SiteNavigationElement JSON-LD schema linking core sitelinks cleanly. */
export function webSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: SITE_NAME,
    alternateName: "SkillSphere Adaptive Test Portal",
    url: `${SITE_URL}/`,
    description: DEFAULT_DESCRIPTION,
    inLanguage: "en-IN",
    publisher: { "@id": `${SITE_URL}/#organization` },
    hasPart: [
      { "@type": "SiteNavigationElement", name: "School Classes (1–12)", url: pageUrl(CLASSES_PATH) },
      { "@type": "SiteNavigationElement", name: "Entrance Exams (NEET, JEE, BITSAT, CUET)", url: pageUrl("/tests/entrance") },
      { "@type": "SiteNavigationElement", name: "Contact Us", url: pageUrl("/contact") },
      { "@type": "SiteNavigationElement", name: "Sitemap", url: pageUrl("/site-map") },
    ],
  };
}

/** Per-route WebPage / CollectionPage / ContactPage JSON-LD schema. */
export function webPageJsonLd({
  name,
  description,
  path,
  type = "WebPage",
  extra = {},
}: {
  name: string;
  description: string;
  path: string;
  type?: "WebPage" | "CollectionPage" | "ContactPage" | "AboutPage";
  extra?: Record<string, unknown>;
}) {
  const url = pageUrl(path);
  return {
    "@context": "https://schema.org",
    "@type": type,
    "@id": `${url}#webpage`,
    url,
    name,
    description,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    publisher: { "@id": `${SITE_URL}/#organization` },
    ...extra,
  };
}

/** BreadcrumbList JSON-LD helper for inner and catalog pages. */
export function breadcrumbJsonLd(items: { name: string; path?: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      ...(item.path ? { item: pageUrl(item.path) } : {}),
    })),
  };
}

/** FAQPage JSON-LD helper for rich FAQ results in Google Search. */
export function faqJsonLd(items: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };
}

/** Course / Mock Test Offering JSON-LD for individual Class and Entrance Exam landing pages. */
export function courseJsonLd({
  name,
  description,
  path,
  educationalLevel,
  freeTests = 5,
}: {
  name: string;
  description: string;
  path: string;
  educationalLevel: string;
  freeTests?: number;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Course",
    name,
    description,
    url: pageUrl(path),
    inLanguage: "en-IN",
    educationalLevel,
    provider: { "@id": `${SITE_URL}/#organization` },
    offers: {
      "@type": "Offer",
      category: "Free Trial & Subscription",
      price: "0",
      priceCurrency: "INR",
      description: `Start with ${freeTests} free adaptive online practice tests with full solutions.`,
    },
  };
}
