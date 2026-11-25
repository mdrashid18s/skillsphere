"use client";

import { useState } from "react";
import { notFound, useParams } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Atom, BookOpen, Check, ChevronDown, Crown, Dna, FileQuestion, FlaskConical, Layers, Lock, Microscope, PlayCircle, Sigma, Sparkles, Timer } from "lucide-react";
import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";
import { PageHero, useStartFreeTest } from "@/components/landing/TestsPageParts";
import { Button, ButtonLink } from "@/components/common/Button";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/contexts/AuthContext";
import { publicCatalogService, type FreeTest, type PublicOwnerDetail } from "@/services/publicCatalog.service";
import { inr } from "@/services/subscription.service";
import type { SubjectIcon } from "@/types/admin";
import type { TestSelection } from "@/types/catalog";
import { ApiError } from "@/types/api";
import { cn } from "@/utils/cn";

const ICONS: Record<SubjectIcon, typeof Atom> = { atom: Atom, flask: FlaskConical, sigma: Sigma, dna: Dna, microscope: Microscope, book: BookOpen };

function selectionFor(d: PublicOwnerDetail, t: FreeTest): TestSelection {
  return d.category === "class"
    ? { category: "class", classId: d.owner.id, subjectId: t.subjectId, topicId: t.topicId, subtopicId: t.subtopicId }
    : { category: "entrance", examId: d.owner.id, subjectId: t.subjectId, topicId: t.topicId, subtopicId: t.subtopicId };
}

function FreeTestCard({ d, t, n, onStart }: { d: PublicOwnerDetail; t: FreeTest; n: number; onStart: () => void }) {
  const Icon = ICONS[t.icon] ?? BookOpen;
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: n * 0.05 }} className="flex flex-col rounded-2xl border border-navy-100 bg-white p-5 shadow-card">
      <div className="flex items-center justify-between">
        <span className="rounded-full bg-accent-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-accent-700">Free test {n}</span>
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-navy-50 text-navy-700 ring-1 ring-inset ring-navy-100">
          <Icon className="h-[18px] w-[18px]" />
        </span>
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-navy-400">
        {d.owner.shortName} · {t.subject}
      </p>
      <p className="mt-1 font-display text-[17px] font-semibold leading-snug text-navy-900">{t.subtopic}</p>
      <p className="text-sm text-navy-500">{t.topic}</p>
      <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs text-navy-500">
        <span className="flex items-center gap-1">
          <FileQuestion className="h-3.5 w-3.5" /> {d.rules.totalQuestions} questions
        </span>
        <span className="flex items-center gap-1">
          <Timer className="h-3.5 w-3.5" /> {d.rules.durationMinutes} min
        </span>
        <span>
          +{d.rules.marksPerQuestion} / −{d.rules.negativeMarks}
        </span>
      </div>
      <div className="flex-1" />
      <Button className="mt-5 w-full" leftIcon={<PlayCircle className="h-4 w-4" />} onClick={onStart}>
        Start free test
      </Button>
    </motion.div>
  );
}

/** /tests/class/{slug} and /tests/entrance/{slug}: syllabus, the free mock tests and the plan. */
export default function OwnerDetailPage() {
  const { category, slug } = useParams<{ category: string; slug: string }>();
  const valid = category === "class" || category === "entrance";
  const { data: d, loading, error, reload } = useAsync(() => publicCatalogService.detail(category as "class" | "entrance", slug), [category, slug], valid);
  const { status } = useAuth();
  const start = useStartFreeTest();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (!valid || (error instanceof ApiError && error.status === 404)) notFound();

  const listLabel = category === "class" ? "Class-wise tests" : "Entrance exam tests";
  const questionTotal = d?.subjects.reduce((n, s) => n + s.questionCount, 0) ?? 0;

  return (
    <>
      <Navbar />
      <main id="main">
        <PageHero
          crumbs={[{ label: "Home", href: "/" }, { label: listLabel, href: `/tests/${category}` }, { label: d?.owner.shortName ?? "…" }]}
          eyebrow={d ? (d.category === "class" ? d.owner.description ?? "Class" : d.owner.conductedBy ? `Conducted by ${d.owner.conductedBy}` : "Entrance exam") : undefined}
          title={d ? (d.category === "class" ? `${d.owner.name} tests` : `${d.owner.shortName} mock tests`) : "Loading…"}
          description={d ? (d.category === "entrance" ? `${d.owner.name}: ${d.owner.description ?? ""}` : `Adaptive tests for every ${d.owner.name} subject, topic and subtopic, for CBSE, ICSE and State boards.`) : undefined}
        >
          {d && (
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <ButtonLink href="#free-tests" variant="accent" size="lg" leftIcon={<Sparkles className="h-4 w-4" />}>
                {d.freeTestLimit} free mock tests
              </ButtonLink>
              <span className="text-sm text-navy-300">
                {d.subjects.length} subjects · {questionTotal.toLocaleString("en-IN")} questions · {d.rules.totalQuestions} Qs in {d.rules.durationMinutes} min
              </span>
            </div>
          )}
        </PageHero>

        {loading && !d ? (
          <div className="container grid gap-4 py-14 sm:grid-cols-2 lg:grid-cols-5">
            {Array.from({ length: 5 }, (_, i) => (
              <CardSkeleton key={i} lines={3} />
            ))}
          </div>
        ) : error || !d ? (
          <div className="container py-14">
            <ErrorState message={error?.message ?? "Couldn't load this page."} onRetry={reload} />
          </div>
        ) : (
          <>
            {/* Free mock tests */}
            <section id="free-tests" className="scroll-mt-20 py-14 sm:py-16">
              <div className="container">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-600">Start free</p>
                    <h2 className="mt-2 font-display text-[26px] font-bold text-navy-900">{d.freeTestLimit} free mock tests</h2>
                    <p className="mt-1 max-w-2xl text-navy-500">
                      {status === "authenticated"
                        ? "Pick any one to start; you'll just choose your board and begin."
                        : "Sign in (or create a free account) to take them. Your first test decides whether your free tests are for classes or entrance exams."}
                    </p>
                  </div>
                  {status !== "authenticated" && (
                    <ButtonLink href="/signup" variant="outline" rightIcon={<ArrowRight className="h-4 w-4" />}>
                      Create free account
                    </ButtonLink>
                  )}
                </div>
                {d.freeTests.length ? (
                  <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                    {d.freeTests.map((t, i) => (
                      <FreeTestCard key={t.subtopicId} d={d} t={t} n={i + 1} onStart={() => start(selectionFor(d, t))} />
                    ))}
                  </div>
                ) : (
                  <p className="mt-8 rounded-2xl border border-navy-100 bg-white p-8 text-center text-sm text-navy-500">Questions for {d.owner.shortName} are being added. Check back soon.</p>
                )}
              </div>
            </section>

            {/* Syllabus */}
            <section className="border-y border-navy-100 bg-white py-14 sm:py-16">
              <div className="container">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-accent-600">Syllabus</p>
                <h2 className="mt-2 font-display text-[26px] font-bold text-navy-900">What you can practise</h2>
                <p className="mt-1 text-navy-500">Pick any subtopic: every test is {d.rules.totalQuestions} questions tuned to your level.</p>
                <div className="mt-8 grid gap-4 lg:grid-cols-2">
                  {d.subjects.map((s) => {
                    const Icon = ICONS[s.icon] ?? BookOpen;
                    const isOpen = open[s.id] ?? true;
                    return (
                      <div key={s.id} className="rounded-2xl border border-navy-100 bg-surface">
                        <button onClick={() => setOpen((o) => ({ ...o, [s.id]: !isOpen }))} aria-expanded={isOpen} className="flex w-full items-center gap-3 p-5 text-left">
                          <span className="grid h-11 w-11 place-items-center rounded-xl bg-navy-900 text-accent-300">
                            <Icon className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-display text-lg font-semibold text-navy-900">{s.name}</span>
                            <span className="block text-sm text-navy-500">
                              {s.topics.length} topics · {s.questionCount.toLocaleString("en-IN")} questions
                            </span>
                          </span>
                          <ChevronDown className={cn("h-5 w-5 text-navy-400 transition", isOpen && "rotate-180")} />
                        </button>
                        {isOpen && (
                          <div className="space-y-3 border-t border-navy-100 px-5 py-4">
                            {s.topics.map((t) => (
                              <div key={t.id}>
                                <p className="flex items-center gap-2 text-sm font-semibold text-navy-800">
                                  <Layers className="h-4 w-4 text-navy-400" /> {t.name}
                                </p>
                                <div className="mt-2 flex flex-wrap gap-1.5 pl-6">
                                  {t.subtopics.map((st) => (
                                    <span key={st.id} className="rounded-lg border border-navy-100 bg-white px-2.5 py-1 text-xs text-navy-600">
                                      {st.name}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Plan */}
            {d.plan && (
              <section className="py-14 sm:py-16">
                <div className="container">
                  <div className="grid items-center gap-8 rounded-3xl bg-navy-900 p-8 text-white sm:p-10 lg:grid-cols-[minmax(0,1fr)_auto]">
                    <div>
                      <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-300">
                        <Crown className="h-4 w-4" /> After your free tests
                      </p>
                      <h2 className="mt-3 font-display text-[28px] font-bold">
                        {d.owner.shortName} package: {d.plan.testCount ? `${d.plan.testCount} tests` : "unlimited tests"} + notes
                      </h2>
                      <ul className="mt-4 grid gap-2 text-sm text-navy-200 sm:grid-cols-2">
                        {[d.plan.testCount ? `${d.plan.testCount} tests on every subject, topic and subtopic` : "Unlimited tests on every subtopic", ...d.plan.features, d.plan.durationDays ? `Valid for ${d.plan.durationDays} days` : "No expiry: use the tests at your own pace"].map((f) => (
                          <li key={f} className="flex items-center gap-2">
                            <Check className="h-4 w-4 text-accent-300" /> {f}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-2xl bg-white/[0.06] p-6 text-center ring-1 ring-inset ring-white/10">
                      <p className="font-display text-[40px] font-extrabold leading-none">{inr(d.plan.price)}</p>
                      <p className="mt-1 text-sm text-navy-300">{d.plan.testCount ? `${d.plan.testCount} tests + notes` : "unlimited tests + notes"}</p>
                      <ButtonLink href={status === "authenticated" ? `/subscription?plan=${d.plan.id}` : "/signup"} variant="accent" className="mt-5 w-full" leftIcon={status === "authenticated" ? <Crown className="h-4 w-4" /> : <Lock className="h-4 w-4" />}>
                        {status === "authenticated" ? "Get this package" : "Start free first"}
                      </ButtonLink>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
