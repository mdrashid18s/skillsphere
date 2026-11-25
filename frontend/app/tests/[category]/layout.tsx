import type { Metadata } from "next";
import { fetchCatalog, SITE_URL } from "@/utils/seo";

/** Title and description for /tests/class and /tests/entrance (with live numbers from the database). */
export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category } = await params;
  const c = await fetchCatalog();
  const free = c?.freeTestLimit ?? 5;
  const q = c?.rules.totalQuestions ?? 50;
  const m = c?.rules.durationMinutes ?? 60;

  if (category === "entrance") {
    const names = c?.exams.map((e) => e.shortName).join(", ") || "NEET, JEE, CUET";
    return {
      title: `Entrance exam mock tests: ${names}`,
      description: `Free online mock tests for ${names}. ${free} free tests, ${q} questions in ${m} minutes, exam-style marking, detailed solutions and an adaptive difficulty that grows with you.`,
      alternates: { canonical: `${SITE_URL}/tests/entrance` },
    };
  }
  const levels = c?.classes.map((x) => x.level) ?? [];
  const range = levels.length ? `Class ${Math.min(...levels)} to ${Math.max(...levels)}` : "Class 1 to 12";
  return {
    title: `Class-wise online tests: ${range}`,
    description: `Chapter-wise practice tests for ${range} (CBSE, ICSE and State boards). ${free} free tests, instant results, topic-wise analysis and a skill score.`,
    alternates: { canonical: `${SITE_URL}/tests/class` },
  };
}

export default function TestsCategoryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
