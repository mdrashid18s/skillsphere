"use client";

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, BookOpen, FileQuestion, GraduationCap, Trophy } from "lucide-react";
import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { PageHero } from "@/components/landing/TestsPageParts";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { useAsync } from "@/hooks/useAsync";
import { publicCatalogService, type PublicCatalog, type PublicClass } from "@/services/publicCatalog.service";
import { inr } from "@/services/subscription.service";
import { useCatalogFacts } from "@/components/landing/useCatalogFacts";
import { EXAM_SEO_MAP, getClassSeo } from "@/utils/seo";
import { catalogItemPath } from "@/utils/catalogPaths";

const STAGES = ["Primary", "Middle school", "Secondary", "Senior secondary"];
const STAGE_RANGE: Record<string, string> = { Primary: "Class 1–5", "Middle school": "Class 6–8", Secondary: "Class 9–10", "Senior secondary": "Class 11–12" };



function ClassCard({ c, free }: { c: PublicClass; free: number }) {
  const seo = getClassSeo(c.slug, c.name, c.stage, c.subjectCount, free);
  return (
    <Link
      href={catalogItemPath("class", c.slug)}
      title={seo.tooltip}
      aria-label={`${c.name} online practice tests — ${c.subjectCount} subjects, ${c.questionCount} questions`}
      className="group flex min-w-0 flex-col rounded-2xl border border-navy-100 bg-white p-3.5 shadow-card transition-colors hover:border-navy-300 sm:p-5"
    >
      <div className="flex items-center gap-2.5 sm:gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl icon-chip font-display text-base font-bold sm:h-11 sm:w-11 sm:text-lg">{c.level}</span>
        <div className="min-w-0">
          <p className="font-display text-[15px] font-semibold text-navy-900 sm:text-base">{c.name}</p>
          {/* The stage is already the section heading; on narrow phone cards it would only be cut off. */}
          <p className="hidden truncate text-xs text-navy-500 sm:block">{c.stage}</p>
        </div>
      </div>
      {/* Phones (two cards per row): subjects and questions on their own lines. */}
      <p className="mt-3 text-[13px] text-navy-500 sm:mt-4 sm:text-sm">
        <span className="block sm:inline">{c.subjectCount} subject{c.subjectCount === 1 ? "" : "s"}</span>
        <span className="hidden sm:inline"> · </span>
        <span className="block sm:inline">{c.questionCount.toLocaleString("en-IN")} questions</span>
      </p>
      <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-navy-900 sm:mt-4">
        View tests <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

/** /classes and /tests/entrance — every class or exam, each linking to its own page. */
export default function TestsCategoryClient({ category, initialData = null }: { category: string; initialData?: PublicCatalog | null }) {
  const { data, loading, error, reload } = useAsync(() => publicCatalogService.list(), [category], true, initialData);
  const facts = useCatalogFacts();
  if (category !== "class" && category !== "entrance") notFound();
  const isClass = category === "class";
  const free = data?.freeTestLimit ?? 5;

  return (
    <>
      <Navbar />
      <main id="main">
        <PageHero
          crumbs={[{ label: "Home", href: "/" }, { label: isClass ? "Classes" : "Entrance Exams" }]}
          eyebrow={isClass ? facts.classRange : facts.examNames.join(" · ")}
          title={isClass ? "Classes" : "Entrance Exams"}
          description={
            isClass
              ? "Practise your school syllabus, class by class. Every class has its own subjects and topics: CBSE, ICSE and State boards."
              : "Full-pattern practice for competitive exams, with exam-style questions and detailed solutions. Each exam has its own syllabus."
          }
        />

        <section className="py-14 sm:py-16">
          <div className="container">
            {loading && !data ? (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {Array.from({ length: 8 }, (_, i) => (
                  <CardSkeleton key={i} lines={2} />
                ))}
              </div>
            ) : error || !data ? (
              <ErrorState message={error?.message ?? "Couldn't load the tests."} onRetry={reload} />
            ) : isClass ? (
              <div className="space-y-12">
                {STAGES.map((stage) => {
                  const list = data.classes.filter((c) => c.stage === stage);
                  if (!list.length) return null;
                  return (
                    <div key={stage}>
                      <div className="mb-5 flex items-baseline justify-between gap-4">
                        <h2 className="flex items-center gap-2 font-display text-xl font-bold text-navy-900">
                          <GraduationCap className="h-5 w-5 text-accent-600" /> {stage}
                        </h2>
                        <span className="text-sm text-navy-400">{STAGE_RANGE[stage]}</span>
                      </div>
                      {/* Two per row from the smallest phone up; an odd last card on a phone takes the full row. */}
                      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
                        {list.map((c) => (
                          <ClassCard key={c.slug} c={c} free={free} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
                {data.exams.map((e) => {
                  const seo = EXAM_SEO_MAP[e.slug];
                  return (
                    <Link
                      key={e.slug}
                      href={catalogItemPath("entrance", e.slug)}
                      title={seo?.tooltip ?? `${e.shortName} Free Mock Tests — ${e.subjectCount} subjects, ${e.questionCount.toLocaleString("en-IN")} questions on SkillSphere`}
                      aria-label={`${e.shortName} mock tests — ${e.name}`}
                      className="group flex min-w-0 flex-col rounded-2xl border border-navy-100 bg-white p-3.5 shadow-card transition-colors hover:border-navy-300 sm:p-6"
                    >
                    <div className="flex items-start justify-between gap-2 sm:gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl icon-chip sm:h-12 sm:w-12">
                        <Trophy className="h-5 w-5 sm:h-6 sm:w-6" />
                      </span>
                      {e.conductedBy && <span className="hidden min-w-0 truncate rounded-full sm:inline bg-surface px-2 py-0.5 text-[11px] sm:px-2.5 sm:py-1 sm:text-xs font-semibold text-navy-600 ring-1 ring-inset ring-navy-100">by {e.conductedBy}</span>}
                    </div>
                    <p className="mt-3 break-words font-display text-[17px] font-bold text-navy-900 sm:mt-5 sm:text-xl">{e.shortName}</p>
                    <p className="break-words text-[12.5px] leading-snug text-navy-500 sm:text-sm">{e.name}</p>
                    {e.conductedBy && <p className="break-words text-[11.5px] text-navy-400 sm:hidden">by {e.conductedBy}</p>}
                    {e.description && <p className="mt-3 hidden text-sm text-navy-600 sm:block">{e.description}</p>}
                    <div className="mt-3 flex flex-col gap-y-1 text-[12.5px] text-navy-500 sm:mt-5 sm:flex-row sm:flex-wrap sm:gap-x-4 sm:text-sm">
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="h-4 w-4 text-navy-400" /> {e.subjectCount} subjects
                      </span>
                      <span className="flex items-center gap-1.5">
                        <FileQuestion className="h-4 w-4 text-navy-400" /> {e.questionCount.toLocaleString("en-IN")} questions
                      </span>
                    </div>
                    <div className="flex-1" />
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-navy-100 pt-3 sm:mt-6 sm:pt-4">
                      <span className="min-w-0 text-[12.5px] text-navy-500 sm:text-sm">
                        {free} free tests
                        {e.planPrice != null && (
                          <span className="hidden sm:inline">
                            {" "}· then {inr(e.planPrice)}
                            {e.planTests ? ` for ${e.planTests} tests` : ""}
                          </span>
                        )}
                      </span>
                      <ArrowRight className="h-5 w-5 shrink-0 text-navy-400 transition group-hover:translate-x-0.5 group-hover:text-navy-900" />
                    </div>
                  </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
