import type { Metadata } from "next";
import { fetchCatalog, SITE_URL } from "@/utils/seo";

/** Per class / per exam title and description, e.g. "NEET mock tests" (from the database). */
export async function generateMetadata({ params }: { params: Promise<{ category: string; slug: string }> }): Promise<Metadata> {
  const { category, slug } = await params;
  const c = await fetchCatalog();
  const free = c?.freeTestLimit ?? 5;
  const q = c?.rules.totalQuestions ?? 50;
  const m = c?.rules.durationMinutes ?? 60;
  const canonical = `${SITE_URL}/tests/${category}/${slug}`;

  if (category === "entrance") {
    const e = c?.exams.find((x) => x.slug === slug);
    const name = e?.shortName ?? slug.toUpperCase();
    return {
      title: `${name} mock tests: free online practice`,
      description: e?.description
        ? `${e.description.trim().replace(/[.\s]*$/, ".")} Start with ${free} free ${name} mock tests: ${q} questions, ${m} minutes, solutions and topic-wise analysis.`
        : `Practise for ${name} with ${free} free mock tests: ${q} questions in ${m} minutes, exam-style marking, solutions and topic-wise analysis.`,
      alternates: { canonical },
    };
  }
  const cls = c?.classes.find((x) => x.slug === slug);
  const name = cls?.name ?? "Class";
  return {
    title: `${name} online tests: chapter-wise practice`,
    description: `${name} practice tests for ${cls?.subjectCount ?? "every"} subjects, chapter and subtopic wise. ${free} free tests, instant results and a skill score that tracks your progress.`,
    alternates: { canonical },
  };
}

export default function TestsDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
