import type { Metadata } from "next";
import { fetchCatalog, pageMetadata } from "@/utils/seo";
import { CLASSES_PATH, ENTRANCE_PATH } from "@/utils/catalogPaths";

/** Title and description for /classes and /tests/entrance (with live numbers from the database). */
export async function generateMetadata({ params }: { params: Promise<{ category: string }> }): Promise<Metadata> {
  const { category } = await params;
  if (category !== "class" && category !== "entrance") {
    return pageMetadata({ title: "Tests", path: `/tests/${category}`, noindex: true });
  }
  const c = await fetchCatalog();
  const free = c?.freeTestLimit ?? 5;
  const q = c?.rules.totalQuestions ?? 50;
  const m = c?.rules.durationMinutes ?? 60;

  if (category === "entrance") {
    const names = c?.exams.map((e) => e.shortName).join(", ") || "NEET, JEE Main, JEE Advanced, BITSAT, CUET";
    return pageMetadata({
      title: `Entrance Exam Mock Tests: ${names}`,
      description: `Free online mock tests for ${names}. ${free} free tests, ${q} questions in ${m} minutes, exam-style marking, detailed solutions and adaptive difficulty that adjusts to your level.`,
      keywords: [
        "entrance exam mock tests India",
        "NEET free online mock test",
        "JEE Main online practice test",
        "JEE Advanced test series",
        "BITSAT free mock test",
        "CUET mock test online",
        "adaptive entrance mock tests",
      ],
      path: ENTRANCE_PATH,
    });
  }

  const levels = c?.classes.map((x) => x.level) ?? [];
  const range = levels.length ? `Class ${Math.min(...levels)} to ${Math.max(...levels)}` : "Class 1 to 12";
  return pageMetadata({
    title: `School Online Practice Tests: ${range} (CBSE, ICSE & State Boards)`,
    description: `Chapter-wise online practice tests for ${range} across CBSE, ICSE and State boards. Start with ${free} free tests, instant scoring, topic-wise analysis and progress tracking.`,
    keywords: [
      "Class 1 to 12 online practice tests",
      "CBSE chapter wise MCQ test",
      "ICSE online mock test",
      "Class 10 board practice tests",
      "Class 12 online mock test",
      "school syllabus MCQ practice India",
    ],
    path: CLASSES_PATH,
  });
}

/** Static build (deploy/make-build.ps1): both lists are built ahead; the Node server renders them when asked. */
export function generateStaticParams() {
  return process.env.STATIC_EXPORT ? [{ category: "class" }, { category: "entrance" }] : [];
}

export default function TestsCategoryLayout({ children }: { children: React.ReactNode }) {
  return children;
}
