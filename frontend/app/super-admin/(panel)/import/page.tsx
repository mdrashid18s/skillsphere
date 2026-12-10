"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowLeft, Check, Download, FileSpreadsheet, FileText, FileUp, Info, Loader2, RotateCcw, XCircle } from "lucide-react";
import type { ImportIssue, ImportReport } from "@/types/admin";
import { ApiError } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { useAsync } from "@/hooks/useAsync";
import { useSite } from "@/contexts/SiteContext";
import { useAuth } from "@/contexts/AuthContext";
import { can } from "@/utils/rbac";
import { RequirePermission } from "@/components/admin/AdminShell";
import { ColumnList, ErrorTable, ReviewCard, SuccessCard } from "@/components/admin/BulkImportViews";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { ProgressBar } from "@/components/common/ProgressBar";
import { cn } from "@/utils/cn";

type Method = "csv" | "docx";
type Stage = "choose" | "checking" | "review" | "importing" | "done";

const MAX_BYTES = 20 * 1024 * 1024;
const STEPS = ["Uploading", "Reading the file", "Checking every question", "Preparing", "Saving"] as const;

const METHODS: Record<Method, { title: string; body: string; accept: string; icon: typeof FileText; tone: string }> = {
  csv: { title: "CSV file", body: "One question per row — fill it in Excel or Google Sheets.", accept: ".csv,text/csv", icon: FileSpreadsheet, tone: "text-success-600 bg-success-50 ring-success-500/20" },
  docx: { title: "Word document", body: "Questions written in Word, with pictures, tables and equations.", accept: ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document", icon: FileText, tone: "text-info-600 bg-info-50 ring-info-200" },
};

const CSV_REQUIRED = ["question_type", "question", "option_a", "option_b", "correct_answer", "course", "subject", "topic", "difficulty", "marks"];
const CSV_OPTIONAL = ["option_c … option_f (2 to 6 options, in order)", "chapter", "negative_marks", "explanation", "source", "year", "question_hi", "option_a_hi … option_f_hi", "explanation_hi"];

const WORD_SAMPLE = `Q1. A ball is thrown at 45° with speed 20 m/s. What is its range?
A) 20 m
B) 40 m
C) 60 m
D) 80 m
Type: Single correct MCQ
Answer: B
Course: Class 12
Subject: Physics
Topic: Kinematics
Difficulty: Medium
Marks: 4
Negative marks: 1
Explanation: R = u² sin 2θ / g = 40 m.

Q2. Which of these molecules are non-polar?
A) CO₂
B) H₂O
C) CH₄
D) NH₃
Type: Multiple correct MCQ
Answer: A, C
Course: Class 12
Subject: Chemistry
Topic: Chemical Bonding
Difficulty: Medium
Marks: 4`;

const formatSize = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

/** A failure that is not about the questions (network, server) shown in the same "Bulk Import Failed" table. */
const issue = (message: string, fix: string): ImportIssue => ({ question: null, location: "File", field: "File", message, fix });

/**
 * Admin → Question bank → Bulk import. CSV or Word, all or nothing: the whole file is read and every
 * question is checked on the server first; only if all of them are valid are they saved together.
 */
export default function BulkImportPage() {
  const toast = useToast();
  const { href } = useSite();
  const { user } = useAuth();
  const input = useRef<HTMLInputElement>(null);
  const [method, setMethod] = useState<Method>("csv");
  const [stage, setStage] = useState<Stage>("choose");
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<ImportReport | null>(null);
  const [step, setStep] = useState(0);
  const [upload, setUpload] = useState(0);
  const [drag, setDrag] = useState(false);
  const [status, setStatus] = useState<"draft" | "review">("review");
  const [failure, setFailure] = useState<{ title: string; summary: string; errors: ImportIssue[] } | null>(null);
  const [imported, setImported] = useState(0);
  const [templateBusy, setTemplateBusy] = useState<Method | null>(null);
  // Template for one course (its subjects and topics only) or for every course.
  const [course, setCourse] = useState("");
  const { data: catalog } = useAsync(() => adminService.catalog(), []);

  const reset = () => {
    setStage("choose");
    setFile(null);
    setReport(null);
    setFailure(null);
    setStep(0);
    setUpload(0);
    if (input.current) input.current.value = "";
  };

  const fail = (title: string, summary: string, errors: ImportIssue[]) => {
    setReport(null);
    setFailure({ title, summary, errors });
    setStage("choose");
  };

  const errorOf = (e: unknown): ImportIssue[] => {
    if (e instanceof ApiError) {
      const listed = Object.values(e.errors).flat();
      if (e.status === 0) return [issue(e.message, "Check the internet connection, then try again.")];
      if (e.status === 413) return [issue("The file is larger than the server accepts.", "Split the questions into smaller files.")];
      return [issue(e.message, e.code === "import_changed" ? "Upload the file again — it is checked again before importing." : "Try again. If it keeps failing, split the file into smaller files.")].concat(listed.filter((m) => m !== e.message).map((m) => issue(m, "Fix this in the file and upload it again.")));
    }
    return [issue(e instanceof Error ? e.message : "Something went wrong.", "Try again.")];
  };

  /** Upload → read → check (server). Nothing is saved. */
  const check = async (f: File) => {
    const ext = extOf(f.name);
    const m: Method | null = ext === "csv" || ext === "txt" ? "csv" : ext === "docx" ? "docx" : null;
    if (!m) {
      setFile(f);
      return fail("Bulk Import Failed", "This type of file can't be imported.", [
        issue(`Unsupported file type (.${ext || "?"}).`, ext === "doc" ? 'This is an old Word file. Open it in Word and use Save As → "Word Document (.docx)".' : ext === "xlsx" || ext === "xls" ? 'Save the sheet as "CSV UTF-8 (.csv)" and upload that.' : "Upload a .csv or .docx file made from the templates."),
      ]);
    }
    if (f.size > MAX_BYTES) {
      setFile(f);
      return fail("Bulk Import Failed", "The file is too large.", [issue(`The file is ${formatSize(f.size)}; the limit is 20 MB.`, "Split the questions into smaller files, or compress the pictures in the Word file (Picture Format → Compress Pictures).")]);
    }
    setMethod(m);
    setFile(f);
    setReport(null);
    setFailure(null);
    setStage("checking");
    setStep(0);
    setUpload(0);
    let reading: ReturnType<typeof setTimeout> | undefined;
    try {
      const r = await adminService.checkImport(f, (p) => {
        setUpload(p);
        if (p >= 100) {
          setStep(1);
          reading = setTimeout(() => setStep(2), 700);
        }
      });
      clearTimeout(reading);
      setReport(r);
      if (r.ok) {
        setStep(3);
        setStage("review");
      } else {
        setStage("choose");
        setFailure({
          title: "Bulk Import Failed",
          summary: r.total ? `Nothing was imported. ${r.invalid} of ${r.total} questions have errors — fix them in the file and upload it again. All ${r.total} are imported together once every question is correct.` : "Nothing was imported. The file could not be read.",
          errors: r.errors,
        });
      }
    } catch (e) {
      clearTimeout(reading);
      setStage("choose");
      setFailure({ title: "Bulk Import Failed", summary: "The file could not be checked. Nothing was imported.", errors: errorOf(e) });
    }
  };

  /** Upload again → check again → save all in one transaction (server). */
  const runImport = async () => {
    if (!file || !report) return;
    setStage("importing");
    setStep(3);
    setUpload(0);
    try {
      const res = await adminService.importQuestions(file, report.checksum, status, (p) => {
        setUpload(p);
        if (p >= 100) setStep(4);
      });
      if (res.imported !== report.total) {
        throw new Error(`Only ${res.imported} of ${report.total} questions were confirmed as saved.`);
      }
      setImported(res.imported);
      setStage("done");
      toast.success(`${res.imported} questions imported`, status === "review" ? "Sent to the reviewer. They go live once published." : "Saved as drafts. Send them for review when ready.");
    } catch (e) {
      setStage("review");
      setFailure({ title: "Bulk Import Failed", summary: "The import was cancelled and nothing was saved.", errors: errorOf(e) });
    }
  };

  const downloadTemplate = async (m: Method) => {
    setTemplateBusy(m);
    try {
      await adminService.downloadImportTemplate(m, course || undefined);
    } catch (e) {
      toast.error("Download failed", e instanceof Error ? e.message : undefined);
    } finally {
      setTemplateBusy(null);
    }
  };

  const downloadErrorReport = () => {
    if (!failure) return;
    const cell = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Question", "Location", "Field", "Error", "How to fix"], ...failure.errors.map((e) => [e.question ?? "", e.location, e.field, e.message, e.fix])];
    const csv = "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `Import_Errors_${(file?.name ?? "file").replace(/\.[^.]+$/, "")}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const busy = stage === "checking" || stage === "importing";
  const overall = stage === "checking" ? upload * 0.35 + (step >= 1 ? 15 : 0) + (step >= 2 ? 15 : 0) : stage === "importing" ? 70 + upload * 0.15 + (step >= 4 ? 10 : 0) : stage === "review" ? 70 : 0;

  return (
    <RequirePermission perm="import">
      {can(user, "questions") && (
        <Link href={href("/questions/all")} className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-navy-500 hover:text-navy-800">
          <ArrowLeft className="h-4 w-4" /> Manage questions
        </Link>
      )}
      <PageHeader title="Bulk import" description="Import hundreds of questions at once from a CSV or Word file. Every question is checked first — if even one has a mistake, nothing is imported." />

      {stage === "done" ? (
        <SuccessCard count={imported} status={status} fileName={file?.name ?? ""} onAnother={reset} bankHref={href("/questions")} allHref={href("/questions/all")} />
      ) : (
        <div className="space-y-6">
          {/* 1. Method + template */}
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-navy-100 bg-white px-5 py-3 shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
            <label htmlFor="template-course" className="text-sm font-medium text-navy-700">
              Template for
            </label>
            <select
              id="template-course"
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              disabled={busy}
              className="h-9 min-w-[200px] rounded-lg border border-navy-200 bg-white px-3 text-sm text-navy-800 focus:border-royal-400 focus:outline-none focus:ring-2 focus:ring-royal-500/20"
            >
              <option value="">All courses</option>
              {!!catalog?.classes.length && (
                <optgroup label="Classes">
                  {[...catalog.classes].sort((a, b) => a.level - b.level).map((c) => (
                    <option key={c.id} value={`class:${c.id}`}>{c.name}</option>
                  ))}
                </optgroup>
              )}
              {!!catalog?.exams.length && (
                <optgroup label="Entrance exams">
                  {catalog.exams.map((x) => (
                    <option key={x.id} value={`exam:${x.id}`}>{x.shortName || x.name}</option>
                  ))}
                </optgroup>
              )}
            </select>
            <span className="text-[13px] text-navy-500">The template lists the exact course, subject and topic names to copy — with sample questions and a guide.</span>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {(Object.keys(METHODS) as Method[]).map((m) => {
              const d = METHODS[m];
              const Icon = d.icon;
              const active = method === m;
              return (
                <div key={m} className={cn("rounded-2xl border bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition", active ? "border-royal-400 ring-2 ring-royal-500/20" : "border-navy-100 hover:border-navy-200", busy && "opacity-60")}>
                  <button type="button" disabled={busy} onClick={() => setMethod(m)} aria-pressed={active} className="flex w-full items-start gap-4 rounded-2xl p-5 pb-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/50">
                    <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-1 ring-inset", d.tone)}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-base font-semibold text-navy-900">{d.title}</span>
                      <span className="mt-0.5 block text-sm text-navy-500">{d.body}</span>
                    </span>
                    <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border transition", active ? "border-royal-600 bg-royal-600 text-white" : "border-navy-300")}>{active && <Check className="h-3 w-3" />}</span>
                  </button>
                  <div className="px-5 pb-5 pl-[84px]">
                    <Button size="sm" variant="outline" loading={templateBusy === m} leftIcon={<Download />} onClick={() => void downloadTemplate(m)}>
                      Download template (.{m})
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
            {/* 2. Upload + progress */}
            <Card>
              <CardBody className="pt-6">
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    if (!busy) setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    const f = e.dataTransfer.files[0];
                    if (f && !busy) void check(f);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition",
                    busy ? "cursor-default border-navy-200 bg-navy-50/40" : "cursor-pointer",
                    !busy && (drag ? "border-royal-400 bg-royal-50" : "border-navy-200 hover:border-royal-300 hover:bg-navy-50/50"),
                  )}
                >
                  <span className="grid h-14 w-14 place-items-center rounded-2xl bg-royal-50 text-royal-600 ring-1 ring-inset ring-royal-100">
                    {busy ? <Loader2 className="h-6 w-6 animate-spin" /> : <FileUp className="h-6 w-6" />}
                  </span>
                  {file ? (
                    <>
                      <p className="mt-3 max-w-full truncate font-semibold text-navy-900">{file.name}</p>
                      <p className="mt-0.5 text-sm text-navy-500">{formatSize(file.size)}{!busy && " · drop another file or click to choose"}</p>
                    </>
                  ) : (
                    <>
                      <p className="mt-3 font-semibold text-navy-900">Drop your {method === "csv" ? "CSV" : "Word"} file here, or click to browse</p>
                      <p className="mt-1 text-sm text-navy-500">{method === "csv" ? ".csv (UTF-8)" : ".docx"} · up to 20 MB · up to 2,000 questions</p>
                    </>
                  )}
                  <input ref={input} type="file" disabled={busy} accept={`${METHODS.csv.accept},${METHODS.docx.accept}`} className="sr-only" onChange={(e) => e.target.files?.[0] && void check(e.target.files[0])} />
                </label>

                {(busy || stage === "review") && (
                  <div className="mt-5">
                    <div className="mb-2 flex items-center justify-between text-xs font-medium text-navy-500">
                      <span>{stage === "review" ? "Checked — ready to import" : STEPS[step]}{(step === 0 || step === 3) && busy ? ` · ${upload}%` : "…"}</span>
                      <span className="tabular-nums">{Math.round(overall)}%</span>
                    </div>
                    <ProgressBar value={overall} tone={stage === "review" ? "success" : "primary"} label="Import progress" />
                    <ol className="mt-4 grid gap-2 sm:grid-cols-5">
                      {STEPS.map((s, i) => {
                        const done = i < step || (stage === "review" && i < 3);
                        const now = busy && i === step;
                        return (
                          <li key={s} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium", done ? "text-success-700" : now ? "bg-royal-50 text-royal-700" : "text-navy-400")}>
                            <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full text-[10px]", done ? "bg-success-500 text-white" : now ? "bg-royal-600 text-white" : "bg-navy-100 text-navy-500")}>
                              {done ? <Check className="h-3 w-3" /> : now ? <Loader2 className="h-3 w-3 animate-spin" /> : i + 1}
                            </span>
                            {s}
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                )}
              </CardBody>
            </Card>

            {/* Format guide */}
            <Card>
              <CardHeader title={method === "csv" ? "How to fill the CSV" : "How to write the Word file"} subtitle="The template has a full guide, sample questions and the course → subject → topic list." />
              <CardBody className="space-y-3 text-sm text-navy-600">
                {method === "csv" ? (
                  <>
                    <p>One question per row. Keep the first row (column names) as it is. Rows starting with <b>#</b> (the guide, notes and catalog) are skipped — leave or delete them. Save as <b>CSV UTF-8</b> so Hindi and symbols stay correct.</p>
                    <ColumnList label="Required" items={CSV_REQUIRED} />
                    <ColumnList label="Optional" items={CSV_OPTIONAL} muted />
                    <p>
                      <b>question_type</b>: single_correct_mcq or multiple_correct_mcq. <b>correct_answer</b>: the correct letter, e.g. B — for multiple correct, every correct letter, e.g. <b>A, C</b>. <b>course</b>: e.g. Class 12 or NEET. <b>difficulty</b>: easy, medium or hard. <b>marks</b>: 1–20. Formulas between <code className="rounded bg-navy-50 px-1">$…$</code>, e.g. <code className="rounded bg-navy-50 px-1">$x^2$</code>.
                    </p>
                  </>
                ) : (
                  <>
                    <p>Start each question with <b>Q1.</b>, <b>Q2.</b> …, then 2 to 6 options <b>A)</b>, <b>B)</b> … <b>F)</b>, then the detail lines. Pictures, tables and Word equations stay where you put them.</p>
                    <pre className="max-h-56 overflow-auto rounded-xl bg-navy-50 p-3 text-[12px] leading-relaxed text-navy-700 ring-1 ring-inset ring-navy-100">{WORD_SAMPLE}</pre>
                  </>
                )}
                <p className="flex gap-2 rounded-xl bg-info-50 p-3 text-[13px] text-info-800 ring-1 ring-inset ring-info-100">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>

                    Two question types: <b>single-correct MCQ</b> (2–6 options, 1 answer) and <b>multiple-correct MCQ</b> (2–6 options, 2 or more answers, e.g. Answer: A, C). Other types are rejected with a clear reason. Negative marking is set per course in Test settings; how multiple-correct answers are marked is set in Settings → Question Types.
                  </span>
                </p>
              </CardBody>
            </Card>
          </div>

          {/* 3. Confirmation */}
          {report && report.ok && (stage === "review" || stage === "importing") && (
            <ReviewCard report={report} status={status} setStatus={setStatus} busy={stage === "importing"} onImport={runImport} onCancel={reset} />
          )}
        </div>
      )}

      <Modal
        open={!!failure}
        onClose={() => setFailure(null)}
        size="lg"
        title={failure?.title ?? ""}
        description={
          <span className="flex items-start gap-2 text-danger-700">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {failure?.summary}
          </span>
        }
        footer={
          <>
            <Button variant="outline" leftIcon={<Download />} onClick={downloadErrorReport}>
              Download Error Report
            </Button>
            <Button
              leftIcon={<RotateCcw />}
              onClick={() => {
                setFailure(null);
                if (stage !== "review") reset();
              }}
            >
              Try Again
            </Button>
          </>
        }
      >
        {failure && <ErrorTable errors={failure.errors} fileName={file?.name} />}
      </Modal>
    </RequirePermission>
  );
}
