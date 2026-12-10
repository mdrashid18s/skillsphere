"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowLeft, CheckCircle2, FileText, FileUp, Image as ImageIcon, ListChecks, RotateCcw, Sigma, X } from "lucide-react";
import type { ImportIssue, ImportReport } from "@/types/admin";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button, ButtonLink } from "@/components/common/Button";
import { Badge, DifficultyBadge } from "@/components/common/Badge";
import { cn } from "@/utils/cn";

/* The parts of Admin → Bulk import: the column list, the error table, the confirmation and the success card. */
export function ColumnList({ label, items, muted }: { label: string; items: string[]; muted?: boolean }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-navy-400">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((c) => (
          <code key={c} className={cn("rounded-md px-1.5 py-0.5 text-[11.5px] ring-1 ring-inset", muted ? "bg-white text-navy-500 ring-navy-100" : "bg-royal-50 text-royal-700 ring-royal-100")}>
            {c}
          </code>
        ))}
      </div>
    </div>
  );
}

export function ErrorTable({ errors, fileName }: { errors: ImportIssue[]; fileName?: string }) {
  const questions = new Set(errors.filter((e) => e.question !== null).map((e) => e.question)).size;
  return (
    <div>
      <p className="mb-3 text-sm text-navy-600">
        {fileName && <b className="text-navy-800">{fileName}</b>} {fileName && "· "}
        {errors.length} {errors.length === 1 ? "problem" : "problems"}
        {questions > 0 && ` in ${questions} ${questions === 1 ? "question" : "questions"}`}
      </p>
      <div className="stack-table max-h-[50vh] overflow-auto rounded-xl border border-navy-100">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 bg-navy-50 text-xs uppercase tracking-wide text-navy-500">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Where</th>
              <th className="px-3 py-2">Problem</th>
              <th className="px-3 py-2">How to fix</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-100 align-top">
            {errors.map((e, i) => (
              <tr key={i}>
                <td className="px-3 py-2.5 tabular-nums text-navy-500">{e.question ?? "—"}</td>
                <td className="whitespace-nowrap px-3 py-2.5">
                  <span className="font-semibold text-navy-800">{e.location}</span>
                  {e.field !== "File" && <span className="block text-xs text-navy-500">{e.field}</span>}
                </td>
                <td className="px-3 py-2.5 text-danger-700">{e.message}</td>
                <td className="px-3 py-2.5 text-navy-600">{e.fix}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value, icon, tone }: { label: string; value: ReactNode; icon: ReactNode; tone: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-navy-100 bg-white p-4">
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl ring-1 ring-inset [&_svg]:h-[18px] [&_svg]:w-[18px]", tone)}>{icon}</span>
      <div className="min-w-0">
        <p className="font-display text-xl font-semibold tabular-nums text-navy-900">{value}</p>
        <p className="truncate text-xs text-navy-500">{label}</p>
      </div>
    </div>
  );
}

export function ReviewCard({ report, status, setStatus, busy, onImport, onCancel }: { report: ImportReport; status: "draft" | "review"; setStatus: (s: "draft" | "review") => void; busy: boolean; onImport: () => void; onCancel: () => void }) {
  const s = report.summary;
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <Card>
        <CardHeader
          title="Ready to import"
          subtitle={`All ${report.total.toLocaleString("en-IN")} questions in ${report.fileName} passed every check. Review and confirm.`}
          action={<Badge tone="success" icon={<CheckCircle2 className="h-3.5 w-3.5" />}>All valid</Badge>}
        />
        <CardBody className="space-y-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Questions found" value={report.total.toLocaleString("en-IN")} icon={<ListChecks />} tone="bg-royal-50 text-royal-600 ring-royal-100" />
            <Stat label="Valid" value={report.valid.toLocaleString("en-IN")} icon={<CheckCircle2 />} tone="bg-success-50 text-success-600 ring-success-500/20" />
            <Stat label={`Type: ${s.types.map((t) => t.name).join(", ")}`} value={s.types.length} icon={<FileText />} tone="bg-iris-50 text-iris-600 ring-iris-100" />
            <Stat label="Pictures" value={s.images} icon={<ImageIcon />} tone="bg-info-50 text-info-600 ring-info-100" />
            <Stat label="Formulas" value={s.formulas} icon={<Sigma />} tone="bg-gold-50 text-gold-700 ring-gold-200/70" />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-navy-100 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-400">Difficulty</p>
              <div className="flex flex-wrap gap-2">
                {(["easy", "medium", "hard"] as const).map((d) => (
                  <span key={d} className="inline-flex items-center gap-2 text-sm text-navy-700">
                    <DifficultyBadge difficulty={d} /> {s.difficulty[d]}
                  </span>
                ))}
              </div>
            </div>
            <div className="rounded-2xl border border-navy-100 p-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-400">Courses &amp; subjects</p>
              <div className="flex flex-wrap gap-1.5">
                {s.subjects.map((x) => (
                  <Badge key={x.name} tone="neutral">
                    {x.name} · {x.count}
                  </Badge>
                ))}
              </div>
            </div>
          </div>

          {report.warnings.length > 0 && (
            <ul className="space-y-1.5 rounded-2xl bg-warning-50 p-4 text-sm text-warning-800 ring-1 ring-inset ring-warning-500/20">
              {report.warnings.map((w) => (
                <li key={w} className="flex gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {w}
                </li>
              ))}
            </ul>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-navy-400">Preview (first {report.preview.length})</p>
            <div className="stack-table overflow-auto rounded-xl border border-navy-100">
              <table className="w-full text-left text-sm">
                <thead className="bg-navy-50 text-xs uppercase tracking-wide text-navy-500">
                  <tr>
                    <th className="px-3 py-2">Where</th>
                    <th className="px-3 py-2">Question</th>
                    <th className="px-3 py-2">Course · subject · topic</th>
                    <th className="px-3 py-2">Level</th>
                    <th className="px-3 py-2">Answer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-100">
                  {report.preview.map((p) => (
                    <tr key={p.number}>
                      <td className="whitespace-nowrap px-3 py-2 text-navy-500">{p.label}</td>
                      <td className="max-w-[340px] px-3 py-2">
                        <span className="line-clamp-2 text-navy-800">{p.text || "(picture)"}</span>
                        {p.images > 0 && (
                          <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-info-700">
                            <ImageIcon className="h-3 w-3" /> {p.images} picture{p.images > 1 && "s"}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-navy-600">
                        {p.course} · {p.subject} · {p.topic}
                      </td>
                      <td className="px-3 py-2">{(p.difficulty === "easy" || p.difficulty === "medium" || p.difficulty === "hard") && <DifficultyBadge difficulty={p.difficulty} />}</td>
                      <td className="px-3 py-2 font-semibold text-navy-800">{p.answer}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col gap-4 border-t border-navy-100 pt-5 lg:flex-row lg:items-center lg:justify-between">
            <fieldset className="flex flex-wrap items-center gap-2" disabled={busy}>
              <legend className="sr-only">Save the questions as</legend>
              <span className="mr-1 text-sm font-medium text-navy-600">Save as</span>
              {(["review", "draft"] as const).map((v) => (
                <label key={v} className={cn("cursor-pointer rounded-xl px-3 py-2 text-sm font-semibold ring-1 ring-inset transition", status === v ? "bg-royal-50 text-royal-700 ring-royal-300" : "bg-white text-navy-600 ring-navy-200 hover:bg-navy-50")}>
                  <input type="radio" name="status" value={v} checked={status === v} onChange={() => setStatus(v)} className="sr-only" />
                  {v === "draft" ? "Draft — not sent yet" : "Send for review"}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="outline" leftIcon={<X />} onClick={onCancel} disabled={busy}>
                Cancel
              </Button>
              <Button variant="success" leftIcon={<FileUp />} loading={busy} onClick={onImport}>
                Import all {report.total.toLocaleString("en-IN")} questions
              </Button>
            </div>
          </div>
        </CardBody>
      </Card>
    </motion.div>
  );
}

export function SuccessCard({ count, status, fileName, onAnother, bankHref, allHref }: { count: number; status: "draft" | "review"; fileName: string; onAnother: () => void; bankHref: string; allHref: string }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}>
      <Card>
        <CardBody className="flex flex-col items-center px-6 py-12 text-center">
          <motion.span initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 18 }} className="grid h-16 w-16 place-items-center rounded-full bg-success-50 text-success-600 ring-8 ring-success-50/50">
            <CheckCircle2 className="h-9 w-9" />
          </motion.span>
          <h2 className="mt-5 font-display text-2xl font-semibold text-navy-900">{count.toLocaleString("en-IN")} questions imported</h2>
          <p className="mt-1.5 max-w-md text-sm text-navy-500">
            Every question in {fileName || "the file"} was saved {status === "review" ? "and sent to the reviewer — they go live for students once a reviewer publishes them" : "as a draft — send them for review from the question list when ready"}.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <ButtonLink href={bankHref} leftIcon={<ArrowLeft />}>
              Back to Question Bank
            </ButtonLink>
            <ButtonLink href={allHref} variant="outline" leftIcon={<ListChecks />}>
              View questions
            </ButtonLink>
            <Button variant="ghost" leftIcon={<RotateCcw />} onClick={onAnother}>
              Import another file
            </Button>
          </div>
        </CardBody>
      </Card>
    </motion.div>
  );
}
