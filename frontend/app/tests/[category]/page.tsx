"use client";

import Link from "next/link";
import { notFound, useParams } from "next/navigation";
import { ArrowRight, BookOpen, FileQuestion, GraduationCap, Sparkles, Timer, Trophy } from "lucide-react";
import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { PageHero } from "@/components/landing/TestsPageParts";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { useAsync } from "@/hooks/useAsync";
import { publicCatalogService, type PublicClass } from "@/services/publicCatalog.service";
import { inr } from "@/services/subscription.service";
import { useCatalogFacts } from "@/components/landing/useCatalogFacts";

const STAGES = ["Primary", "Middle school", "Secondary", "Senior secondary"];
const STAGE_RANGE: Record<string, string> = { Primary: "Class 1–5", "Middle school": "Class 6–8", Secondary: "Class 9–10", "Senior secondary": "Class 11–12" };

function Stat({ icon: Icon, children }: { icon: typeof Timer; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1.5 text-sm text-white">
      <Icon className="h-4 w-4 text-accent-300" /> {children}
    </span>
  );
}

function ClassCard({ c }: { c: PublicClass }) {
  return (
    <Link href={`/tests/class/${c.slug}`} className="group flex flex-col rounded-2xl border border-navy-100 bg-white p-5 shadow-card transition-colors hover:border-navy-300">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-navy-900 font-display text-lg font-bold text-accent-300">{c.level}</span>
        <div>
          <p className="font-display text-base font-semibold text-navy-900">{c.name}</p>
          <p className="text-xs text-navy-500">{c.stage}</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-navy-500">
        {c.subjectCount} subject{c.subjectCount === 1 ? "" : "s"} · {c.questionCount.toLocaleString("en-IN")} questions
      </p>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-navy-900">
        View tests <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

/** /tests/class and /tests/entrance — every class or exam, each linking to its own page. */
export default function TestsCategoryPage() {
  const { category } = useParams<{ category: string }>();
  const { data, loading, error, reload } = useAsync(() => publicCatalogService.list(), []);
  const facts = useCatalogFacts();
  if (category !== "class" && category !== "entrance") notFound();
  const isClass = category === "class";
  const free = data?.freeTestLimit ?? 5;

  return (
    <>
      <Navbar />
      <main id="main">
        <PageHero
          crumbs={[{ label: "Home", href: "/" }, { label: isClass ? "Class-wise tests" : "Entrance exam tests" }]}
          eyebrow={isClass ? facts.classRange : facts.examNames.join(" · ")}
          title={isClass ? "Class-wise tests" : "Entrance exam tests"}
          description={
            isClass
              ? "Practise your school syllabus, class by class. Every class has its own subjects, topics and subtopics: CBSE, ICSE and State boards."
              : "Full-pattern practice for competitive exams, with exam-style questions and negative marking. Each exam has its own syllabus."
          }
        >
          <div className="mt-7 flex flex-wrap gap-2">
            <Stat icon={Sparkles}>{free} free mock tests</Stat>
            <Stat icon={FileQuestion}>{data?.rules.totalQuestions ?? 50} questions each</Stat>
            <Stat icon={Timer}>{data?.rules.durationMinutes ?? 60} minutes</Stat>
          </div>
        </PageHero>

        <section className="py-14 sm:py-16">
          <div className="container">
            {loading && !data ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {list.map((c) => (
                          <ClassCard key={c.slug} c={c} />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {data.exams.map((e) => (
                  <Link key={e.slug} href={`/tests/entrance/${e.slug}`} className="group flex flex-col rounded-2xl border border-navy-100 bg-white p-6 shadow-card transition-colors hover:border-navy-300">
                    <div className="flex items-start justify-between gap-3">
                      <span className="grid h-12 w-12 place-items-center rounded-xl bg-navy-900 text-accent-300">
                        <Trophy className="h-6 w-6" />
                      </span>
                      {e.conductedBy && <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-navy-600 ring-1 ring-inset ring-navy-100">by {e.conductedBy}</span>}
                    </div>
                    <p className="mt-5 font-display text-xl font-bold text-navy-900">{e.shortName}</p>
                    <p className="text-sm text-navy-500">{e.name}</p>
                    {e.description && <p className="mt-3 text-sm text-navy-600">{e.description}</p>}
                    <div className="mt-5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-navy-500">
                      <span className="flex items-center gap-1.5">
                        <BookOpen className="h-4 w-4 text-navy-400" /> {e.subjectCount} subjects
                      </span>
                      <span className="flex items-center gap-1.5">
                        <FileQuestion className="h-4 w-4 text-navy-400" /> {e.questionCount.toLocaleString("en-IN")} questions
                      </span>
                    </div>
                    <div className="flex-1" />
                    <div className="mt-6 flex items-center justify-between border-t border-navy-100 pt-4">
                      <span className="text-sm text-navy-500">
                        {free} free tests{e.planPrice != null && <> · then {inr(e.planPrice)}{e.planTests ? ` for ${e.planTests} tests` : ""}</>}
                      </span>
                      <ArrowRight className="h-5 w-5 text-navy-400 transition group-hover:translate-x-0.5 group-hover:text-navy-900" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
