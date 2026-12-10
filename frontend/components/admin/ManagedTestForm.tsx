"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowLeft, ArrowUp, Check, Crown, Lock, Plus, Save, Search, Sparkles, Trash2 } from "lucide-react";
import { adminService } from "@/services/admin.service";
import {
  managedTestService,
  type ManagedTestAccessType,
  type ManagedTestDetail,
  type ManagedTestLevel,
  type ManagedTestMeta,
  type ManagedTestQuestionItem,
} from "@/services/managedTest.service";
import { useToast } from "@/contexts/ToastContext";
import type { AdminQuestion } from "@/types/admin";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { DifficultyBadge } from "@/components/common/Badge";
import { cn } from "@/utils/cn";

interface PickedQuestion {
  id: string;
  text: string;
  difficulty: ManagedTestLevel;
  subject?: string | null;
  topic?: string | null;
}

const BANK_PAGE = 15;

const field = "h-10 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-900 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100 disabled:bg-surface";
const labelCls = "mb-1 block text-xs font-semibold text-navy-700";

const toLocalDatetimeInput = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * Manage Tests → Create / Edit a test, as a full page: 1) title, 2) who can take it (course, free or paid),
 * 3) the paper's settings, 4) the questions from the Question Bank, in order. A published test, or one
 * students have taken, keeps its questions and marking.
 */
export function ManagedTestForm({ meta, editing }: { meta: ManagedTestMeta; editing?: ManagedTestDetail | null }) {
  const toast = useToast();
  const router = useRouter();
  const t = editing?.test;
  const isEdit = Boolean(t);
  const isPublished = t?.status === "published";
  const questionsLocked = isPublished || Boolean(t?.hasAttempts);
  const backHref = t ? `/super-admin/tests/${t.id}` : "/super-admin/tests";

  const [title, setTitle] = useState(t?.title ?? "");
  const [description, setDescription] = useState(t?.description ?? "");
  const [scopeType, setScopeType] = useState<"all" | "class" | "entrance">(t?.category ?? "all");
  const [classId, setClassId] = useState(t?.classId ?? "");
  const [examId, setExamId] = useState(t?.examId ?? "");
  const [level, setLevel] = useState<ManagedTestLevel>(t?.level ?? "easy");
  const [accessType, setAccessType] = useState<ManagedTestAccessType>(t?.accessType ?? "free");
  const [durationMinutes, setDurationMinutes] = useState(t?.durationMinutes ?? 20);
  const [marksPerQuestion, setMarksPerQuestion] = useState(t?.marksPerQuestion ?? 4);
  const [negativeMarks, setNegativeMarks] = useState(t?.negativeMarks ?? 1);
  const [maxAttempts, setMaxAttempts] = useState<string>(t ? (t.maxAttempts == null ? "" : String(t.maxAttempts)) : "1");
  const [availableFrom, setAvailableFrom] = useState(toLocalDatetimeInput(t?.availableFrom));
  const [availableUntil, setAvailableUntil] = useState(toLocalDatetimeInput(t?.availableUntil));
  const [selectedPlanIds, setSelectedPlanIds] = useState<string[]>(t?.plans.map((p) => p.id) ?? []);
  const [picked, setPicked] = useState<PickedQuestion[]>(
    (editing?.questions ?? []).map((q: ManagedTestQuestionItem) => ({ id: q.id, text: q.text, difficulty: q.difficulty, subject: q.subject, topic: q.topic })),
  );
  const [saving, setSaving] = useState(false);

  // Question Bank browser
  const [qSearch, setQSearch] = useState("");
  const [qSearchDebounced, setQSearchDebounced] = useState("");
  const [qSubject, setQSubject] = useState("");
  const [qDifficulty, setQDifficulty] = useState("");
  const [qPage, setQPage] = useState(1);
  const [bankRows, setBankRows] = useState<AdminQuestion[]>([]);
  const [bankTotal, setBankTotal] = useState(0);
  const [bankLoading, setBankLoading] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setQSearchDebounced(qSearch.trim()), 300);
    return () => clearTimeout(timer);
  }, [qSearch]);

  useEffect(() => {
    setQPage(1);
  }, [qSearchDebounced, qSubject, qDifficulty, classId, examId, scopeType]);

  useEffect(() => {
    if (questionsLocked) return;
    let active = true;
    setBankLoading(true);
    adminService
      .questionPage({
        page: qPage,
        perPage: BANK_PAGE,
        status: "active",
        search: qSearchDebounced || undefined,
        subjectId: qSubject || undefined,
        difficulty: (qDifficulty as ManagedTestLevel) || undefined,
        classId: scopeType === "class" && classId ? classId : undefined,
        examId: scopeType === "entrance" && examId ? examId : undefined,
      })
      .then((res) => {
        if (!active) return;
        setBankRows(res.data);
        setBankTotal(res.meta.total);
      })
      .catch(() => {
        if (active) setBankRows([]);
      })
      .finally(() => {
        if (active) setBankLoading(false);
      });
    return () => {
      active = false;
    };
  }, [questionsLocked, qPage, qSearchDebounced, qSubject, qDifficulty, scopeType, classId, examId]);

  const filteredSubjects = useMemo(() => {
    const list = meta.subjects;
    if (scopeType === "class" && classId) return list.filter((s) => s.classId === classId);
    if (scopeType === "entrance" && examId) return list.filter((s) => s.examId === examId);
    return list;
  }, [meta.subjects, scopeType, classId, examId]);

  // Every class and exam has its own Biology, English…, so with more than one course in the list the
  // subjects are grouped under their course's name instead of repeating bare names.
  const subjectGroups = useMemo(() => {
    const courses = [...meta.classes.map((c) => ({ key: `c:${c.id}`, name: c.name })), ...meta.exams.map((e) => ({ key: `e:${e.id}`, name: e.name }))];
    return courses
      .map((c) => ({ ...c, subjects: filteredSubjects.filter((s) => (s.classId ? `c:${s.classId}` : `e:${s.examId}`) === c.key) }))
      .filter((g) => g.subjects.length > 0);
  }, [meta.classes, meta.exams, filteredSubjects]);

  // A subject from another course is dropped when the class or exam changes.
  useEffect(() => {
    if (qSubject && !filteredSubjects.some((s) => s.id === qSubject)) setQSubject("");
  }, [filteredSubjects, qSubject]);

  const filteredPlans = useMemo(() => {
    const list = meta.plans;
    if (scopeType === "class" && classId) return list.filter((p) => p.classId === classId);
    if (scopeType === "entrance" && examId) return list.filter((p) => p.examId === examId);
    return list;
  }, [meta.plans, scopeType, classId, examId]);

  const pickedIds = useMemo(() => new Set(picked.map((p) => p.id)), [picked]);
  const mix = useMemo(() => {
    const m = { easy: 0, medium: 0, hard: 0 };
    picked.forEach((q) => (m[q.difficulty] += 1));
    return m;
  }, [picked]);

  const toggleQuestion = (q: AdminQuestion) => {
    if (questionsLocked) return;
    setPicked((prev) =>
      prev.some((p) => p.id === q.id) ? prev.filter((p) => p.id !== q.id) : [...prev, { id: q.id, text: q.text, difficulty: q.difficulty, subject: q.subject, topic: q.topic }],
    );
  };

  const addPage = () => {
    if (questionsLocked) return;
    setPicked((prev) => [
      ...prev,
      ...bankRows.filter((q) => !prev.some((p) => p.id === q.id)).map((q) => ({ id: q.id, text: q.text, difficulty: q.difficulty, subject: q.subject, topic: q.topic })),
    ]);
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    if (questionsLocked) return;
    const next = idx + dir;
    if (next < 0 || next >= picked.length) return;
    setPicked((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const togglePlan = (id: string) => setSelectedPlanIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a test title.");
      return;
    }
    if (scopeType === "class" && !classId) {
      toast.error("Choose the class.");
      return;
    }
    if (scopeType === "entrance" && !examId) {
      toast.error("Choose the entrance exam.");
      return;
    }
    if (accessType === "paid" && selectedPlanIds.length === 0) {
      toast.error("Select at least one paid subscription plan for a Paid Test.");
      return;
    }
    setSaving(true);
    try {
      const parsedAttempts = maxAttempts.trim() === "" ? null : Math.max(1, Number(maxAttempts));
      const payload = {
        title: title.trim(),
        description: description.trim() || null,
        class_id: scopeType === "class" && classId ? Number(classId) : null,
        entrance_exam_id: scopeType === "entrance" && examId ? Number(examId) : null,
        level,
        access_type: accessType,
        max_attempts: parsedAttempts,
        duration_minutes: durationMinutes,
        marks_per_question: marksPerQuestion,
        negative_marks: negativeMarks,
        available_from: availableFrom ? new Date(availableFrom).toISOString() : null,
        available_until: availableUntil ? new Date(availableUntil).toISOString() : null,
        plan_ids: accessType === "paid" ? selectedPlanIds.map(Number) : [],
        ...(questionsLocked ? {} : { question_ids: picked.map((p) => Number(p.id)) }),
      };

      if (t) {
        await managedTestService.update(t.id, payload);
        toast.success("Test updated.");
        router.push(`/super-admin/tests/${t.id}`);
      } else {
        const created = await managedTestService.create(payload);
        toast.success("Draft test created. Review & publish when ready.");
        router.push(`/super-admin/tests/${created.test.id}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save test.");
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save}>
      <div className="mb-4">
        <Link href={backHref} className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-600 hover:text-navy-900">
          <ArrowLeft className="h-4 w-4" /> {isEdit ? "Back to the test" : "Back to Manage Tests"}
        </Link>
      </div>
      <PageHeader
        title={isEdit ? `Edit: ${t!.title}` : "Create a test"}
        description={isEdit ? "Change the test's settings and questions, then save." : "Fill in the details, choose who can take it, then pick the questions. It is saved as a draft; publish it from the test's page."}
      />

      <div className="space-y-6">
        {questionsLocked && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>
              {isPublished
                ? "This test is published. Only the title, description, availability, attempt limit and plans can be changed. Unpublish it to change the questions."
                : "Students have already taken this test, so its questions and marking can’t change (their results stay correct)."}
            </span>
          </div>
        )}

        {/* 1. Details */}
        <Card>
          <CardHeader title="1. Test details" subtitle="The name and instructions students see before they start." />
          <CardBody className="grid gap-4">
            <div>
              <label className={labelCls} htmlFor="mt-title">
                Test title *
              </label>
              <input id="mt-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Free Foundation Test 1 · Physics & Math" className={field} required maxLength={160} />
            </div>
            <div>
              <label className={labelCls} htmlFor="mt-desc">
                Instructions / description
              </label>
              <textarea
                id="mt-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Instructions shown to students before starting the test…"
                className="w-full rounded-xl border border-navy-200 bg-white p-3 text-sm text-navy-900 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
              />
            </div>
          </CardBody>
        </Card>

        {/* 2. Who can take it */}
        <Card>
          <CardHeader title="2. Who can take it" subtitle="The course it belongs to, and whether it is free or needs a plan." />
          <CardBody className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <span className={labelCls}>Course</span>
                <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-navy-100 bg-surface p-1">
                  {(
                    [
                      ["all", "All students"],
                      ["class", "Class"],
                      ["entrance", "Exam"],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setScopeType(k);
                        if (k !== "class") setClassId("");
                        if (k !== "entrance") setExamId("");
                      }}
                      className={cn("rounded-lg py-2 text-xs font-semibold transition", scopeType === k ? "bg-navy-900 text-white" : "text-navy-600 hover:text-navy-900")}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {scopeType === "class" && (
                <div>
                  <label className={labelCls} htmlFor="mt-class">
                    Class *
                  </label>
                  <select id="mt-class" value={classId} onChange={(e) => setClassId(e.target.value)} className={field} required>
                    <option value="">Choose class…</option>
                    {meta.classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {scopeType === "entrance" && (
                <div>
                  <label className={labelCls} htmlFor="mt-exam">
                    Entrance exam *
                  </label>
                  <select id="mt-exam" value={examId} onChange={(e) => setExamId(e.target.value)} className={field} required>
                    <option value="">Choose exam…</option>
                    {meta.exams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className={cn(scopeType === "all" && "md:col-span-2")}>
                <span className={labelCls}>Access</span>
                <div className="grid max-w-md grid-cols-2 gap-1.5 rounded-xl border border-navy-100 bg-surface p-1">
                  <button
                    type="button"
                    onClick={() => setAccessType("free")}
                    className={cn("flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition", accessType === "free" ? "bg-success-600 text-white" : "text-navy-600 hover:text-navy-900")}
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Free test
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccessType("paid")}
                    className={cn("flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition", accessType === "paid" ? "bg-royal-600 text-white" : "text-navy-600 hover:text-navy-900")}
                  >
                    <Crown className="h-3.5 w-3.5" /> Paid plan
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-navy-500">
                  {accessType === "free" ? "Every student of the course can take it, no plan needed." : "Only students with an active plan ticked below can take it."}
                </p>
              </div>
            </div>

            {accessType === "paid" && (
              <div className="rounded-2xl border border-navy-100 bg-surface/60 p-4">
                <p className="text-sm font-semibold text-navy-800">Plans that unlock this test *</p>
                <p className="text-xs text-navy-500">Only students with an active, unexpired subscription to a ticked plan can start this test.</p>
                {filteredPlans.length === 0 ? (
                  <p className="mt-3 text-xs text-navy-400">No plans for this course yet.</p>
                ) : (
                  <div className="mt-3 grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
                    {filteredPlans.map((pl) => {
                      const checked = selectedPlanIds.includes(pl.id);
                      return (
                        <label
                          key={pl.id}
                          className={cn(
                            "flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2 text-xs transition",
                            checked ? "border-royal-300 bg-royal-50 text-royal-900" : "border-navy-100 bg-white text-navy-700 hover:bg-surface",
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <input type="checkbox" checked={checked} onChange={() => togglePlan(pl.id)} className="rounded text-royal-600" />
                            <span className="truncate font-semibold">{pl.name}</span>
                          </span>
                          <span className="shrink-0 font-semibold text-navy-500">₹{pl.price}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </CardBody>
        </Card>

        {/* 3. Paper settings */}
        <Card>
          <CardHeader title="3. Paper settings" subtitle="Time, marking, attempts and when the test is open." />
          <CardBody className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className={labelCls} htmlFor="mt-level">
                Difficulty (leaderboard)
              </label>
              <select id="mt-level" value={level} disabled={questionsLocked} onChange={(e) => setLevel(e.target.value as ManagedTestLevel)} className={field}>
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="mt-dur">
                Duration (minutes)
              </label>
              <input id="mt-dur" type="number" min={5} max={360} disabled={questionsLocked} value={durationMinutes} onChange={(e) => setDurationMinutes(Math.max(5, Number(e.target.value)))} className={field} />
            </div>
            <div>
              <label className={labelCls} htmlFor="mt-marks">
                Marks per question
              </label>
              <input id="mt-marks" type="number" min={1} max={20} disabled={questionsLocked} value={marksPerQuestion} onChange={(e) => setMarksPerQuestion(Math.max(1, Number(e.target.value)))} className={field} />
            </div>
            <div>
              <label className={labelCls} htmlFor="mt-neg">
                Negative marks
              </label>
              <input id="mt-neg" type="number" min={0} max={10} disabled={questionsLocked} value={negativeMarks} onChange={(e) => setNegativeMarks(Math.max(0, Number(e.target.value)))} className={field} />
            </div>
            <div>
              <label className={labelCls} htmlFor="mt-att">
                Attempt limit
              </label>
              <input id="mt-att" type="number" min={1} max={100} value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} placeholder="Unlimited" className={field} />
            </div>
            <div className="sm:col-span-1 lg:col-span-2">
              <label className={labelCls} htmlFor="mt-from">
                Available from (optional)
              </label>
              <input id="mt-from" type="datetime-local" value={availableFrom} onChange={(e) => setAvailableFrom(e.target.value)} className={field} />
            </div>
            <div className="sm:col-span-1 lg:col-span-2">
              <label className={labelCls} htmlFor="mt-until">
                Closes at (optional)
              </label>
              <input id="mt-until" type="datetime-local" value={availableUntil} onChange={(e) => setAvailableUntil(e.target.value)} className={field} />
            </div>
          </CardBody>
        </Card>

        {/* 4. Questions */}
        <Card>
          <CardHeader
            title={`4. Questions (${picked.length} selected · ${picked.length * marksPerQuestion} max marks)`}
            subtitle={
              questionsLocked
                ? "The questions of this test can’t change."
                : "Every student gets exactly these questions in this order. Pick from the Question Bank on the left; reorder on the right."
            }
          />
          <CardBody>
            <div className={cn("grid gap-5", questionsLocked ? "grid-cols-1" : "lg:grid-cols-2")}>
              {!questionsLocked && (
                <div className="flex min-w-0 flex-col rounded-xl border border-navy-100 bg-surface/40 p-3">
                  <div className="mb-3 grid gap-2 sm:grid-cols-3">
                    <div className="relative sm:col-span-3">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
                      <input value={qSearch} onChange={(e) => setQSearch(e.target.value)} placeholder="Search the Question Bank…" className={cn(field, "pl-9")} />
                    </div>
                    <select value={qSubject} onChange={(e) => setQSubject(e.target.value)} className={cn(field, "sm:col-span-2")} aria-label="Subject">
                      <option value="">All subjects</option>
                      {subjectGroups.length === 1
                        ? subjectGroups[0].subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))
                        : subjectGroups.map((g) => (
                            <optgroup key={g.key} label={g.name}>
                              {g.subjects.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name} · {g.name}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                    </select>
                    <select value={qDifficulty} onChange={(e) => setQDifficulty(e.target.value)} className={field} aria-label="Difficulty">
                      <option value="">Any difficulty</option>
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                  </div>

                  <div className="mb-2 flex items-center justify-between text-xs text-navy-500">
                    <span>{bankLoading ? "Loading…" : `${bankTotal.toLocaleString("en-IN")} matching questions`}</span>
                    {bankRows.length > 0 && (
                      <button type="button" onClick={addPage} className="font-semibold text-royal-700 hover:text-royal-900">
                        Add all on this page
                      </button>
                    )}
                  </div>

                  <div className="max-h-[34rem] min-h-[16rem] flex-1 space-y-2 overflow-y-auto pr-1">
                    {bankLoading ? (
                      <p className="py-10 text-center text-sm text-navy-400">Loading Question Bank…</p>
                    ) : bankRows.length === 0 ? (
                      <p className="py-10 text-center text-sm text-navy-400">No active questions match this filter.</p>
                    ) : (
                      bankRows.map((q) => {
                        const added = pickedIds.has(q.id);
                        return (
                          <div key={q.id} className={cn("flex items-start justify-between gap-3 rounded-lg border p-2.5 text-sm", added ? "border-royal-200 bg-royal-50/50" : "border-navy-100 bg-white")}>
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 font-medium text-navy-800">{q.text}</p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-navy-500">
                                <span>{q.subject}</span>
                                <span>·</span>
                                <span>{q.topic}</span>
                                <DifficultyBadge difficulty={q.difficulty} />
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => toggleQuestion(q)}
                              className={cn(
                                "inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition",
                                added ? "bg-royal-600 text-white hover:bg-royal-700" : "border border-navy-200 bg-white text-navy-700 hover:bg-surface",
                              )}
                            >
                              {added ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                              {added ? "Added" : "Add"}
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {bankTotal > BANK_PAGE && (
                    <div className="mt-3 flex items-center justify-between border-t border-navy-100 pt-3 text-xs text-navy-500">
                      <span>
                        Page {qPage} of {Math.ceil(bankTotal / BANK_PAGE)}
                      </span>
                      <div className="flex gap-1.5">
                        <Button type="button" size="sm" variant="outline" disabled={qPage <= 1} onClick={() => setQPage((p) => p - 1)}>
                          Prev
                        </Button>
                        <Button type="button" size="sm" variant="outline" disabled={qPage * BANK_PAGE >= bankTotal} onClick={() => setQPage((p) => p + 1)}>
                          Next
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex min-w-0 flex-col rounded-xl border border-navy-100 bg-white p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-navy-800">Selected questions ({picked.length})</p>
                  {picked.length > 0 && (
                    <div className="flex items-center gap-2 text-xs text-navy-500">
                      <span>
                        {mix.easy} easy · {mix.medium} medium · {mix.hard} hard
                      </span>
                      {!questionsLocked && (
                        <button type="button" onClick={() => setPicked([])} className="font-semibold text-danger-600 hover:text-danger-700">
                          Remove all
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {picked.length === 0 ? (
                  <p className="py-16 text-center text-sm text-navy-400">Add questions from the Question Bank to build this test.</p>
                ) : (
                  <ol className="max-h-[38rem] space-y-2 overflow-y-auto pr-1">
                    {picked.map((q, idx) => (
                      <li key={q.id} className="flex items-start justify-between gap-2 rounded-lg border border-navy-100 bg-surface/40 p-2.5 text-sm">
                        <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded bg-navy-900 text-[11px] font-bold text-white">{idx + 1}</span>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 font-medium text-navy-800">{q.text}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-navy-500">
                            {q.subject && <span>{q.subject}</span>}
                            {q.topic && <span>· {q.topic}</span>}
                            <DifficultyBadge difficulty={q.difficulty} />
                          </div>
                        </div>
                        {!questionsLocked && (
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button type="button" disabled={idx === 0} onClick={() => moveQuestion(idx, -1)} title="Move up" aria-label="Move up" className="rounded p-1 text-navy-500 hover:bg-navy-100 disabled:opacity-30">
                              <ArrowUp className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === picked.length - 1}
                              onClick={() => moveQuestion(idx, 1)}
                              title="Move down"
                              aria-label="Move down"
                              className="rounded p-1 text-navy-500 hover:bg-navy-100 disabled:opacity-30"
                            >
                              <ArrowDown className="h-4 w-4" />
                            </button>
                            <button type="button" onClick={() => setPicked((prev) => prev.filter((item) => item.id !== q.id))} title="Remove" aria-label="Remove" className="rounded p-1 text-danger-600 hover:bg-danger-50">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          </CardBody>
        </Card>

        {/* Save bar */}
        <div className="sticky bottom-0 z-10 -mx-1 flex flex-col gap-3 rounded-2xl border border-navy-100 bg-white/95 p-4 shadow-card backdrop-blur sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-navy-600">
            <b className="text-navy-900">{accessType === "free" ? "Free test" : "Paid plan test"}</b> · {picked.length} {picked.length === 1 ? "question" : "questions"} · {durationMinutes} min ·{" "}
            {picked.length * marksPerQuestion} marks
            {!isEdit && <span className="block text-xs text-navy-400">Saved as a draft — students see it only after you publish it.</span>}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => router.push(backHref)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving} leftIcon={<Save />}>
              {isEdit ? "Save changes" : "Save draft test"}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
