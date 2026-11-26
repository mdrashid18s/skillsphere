"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Download, FileUp, XCircle } from "lucide-react";
import type { BulkImportRow } from "@/types/admin";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Badge } from "@/components/common/Badge";
import { IMPORT_COLUMNS, SAMPLE_CSV, parseCsv, toImportRows } from "@/utils/csv";
import { cn } from "@/utils/cn";

const MAX_BYTES = 5 * 1024 * 1024;

export default function AdminImportPage() {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [rows, setRows] = useState<BulkImportRow[] | null>(null);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [importing, setImporting] = useState(false);

  const load = async (f: File) => {
    if (!/\.csv$/i.test(f.name)) return toast.error("Unsupported file", "Upload a .csv file.");
    if (f.size > MAX_BYTES) return toast.error("File too large", "The limit is 5 MB.");
    const { rows: r, headerError: he } = toImportRows(parseCsv(await f.text()));
    setFile(f);
    setRows(r);
    setHeaderError(he);
  };

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([SAMPLE_CSV], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "questions-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const valid = rows?.filter((r) => !r.errors.length).length ?? 0;
  const invalid = (rows?.length ?? 0) - valid;

  const runImport = async () => {
    if (!rows || !file) return;
    setImporting(true);
    try {
      const res = await adminService.importQuestions(rows, file);
      toast.success(`Imported ${res.imported} questions`, res.failed ? `${res.failed} rows were skipped due to errors.` : "All imported as drafts for review.");
      setRows(null);
      setFile(null);
    } catch (e) {
      toast.error("Import failed", e instanceof Error ? e.message : undefined);
    } finally {
      setImporting(false);
    }
  };

  return (
    <RequirePermission perm="questions.import">
      <PageHeader title="Bulk import" description="Upload a CSV of questions. Rows are validated before import and saved as drafts." action={<Button variant="outline" leftIcon={<Download className="h-4 w-4" />} onClick={downloadTemplate}>Download template</Button>} />
      <div className="grid gap-6">
        <Card>
          <CardBody className="pt-6">
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                const f = e.dataTransfer.files[0];
                if (f) void load(f);
              }}
              className={cn("flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition", drag ? "border-primary-400 bg-primary-50" : "border-navy-200 hover:border-primary-300 hover:bg-navy-50/50")}
            >
              <FileUp className="h-8 w-8 text-primary-600" />
              <p className="mt-3 font-semibold text-navy-900">{file ? file.name : "Drop a CSV file here, or click to browse"}</p>
              <p className="mt-1 text-sm text-navy-500">Up to 5 MB · UTF-8</p>
              <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => e.target.files?.[0] && void load(e.target.files[0])} />
            </label>
            <p className="mt-4 text-xs text-navy-500">
              Required columns: <code className="rounded bg-navy-50 px-1 py-0.5 text-[11px]">{IMPORT_COLUMNS.join(", ")}</code>
            </p>
            <p className="mt-1.5 text-xs text-navy-500">
              Optional columns: <code className="rounded bg-navy-50 px-1 py-0.5 text-[11px]">source (practice, pyq, ncert, mock), year, question_hi, option_a_hi, option_b_hi, option_c_hi, option_d_hi, explanation_hi</code>
            </p>
          </CardBody>
        </Card>

        {headerError && (
          <div role="alert" className="rounded-2xl border border-danger-500/20 bg-danger-50 p-4 text-sm text-danger-700">
            {headerError}
          </div>
        )}

        {rows && !headerError && (
          <Card>
            <CardHeader
              title="Preview"
              subtitle={`${rows.length} rows found`}
              action={
                <div className="flex gap-2">
                  <Badge tone="success">{valid} valid</Badge>
                  {invalid > 0 && <Badge tone="danger">{invalid} with errors</Badge>}
                </div>
              }
            />
            <CardBody>
              <div className="max-h-[420px] overflow-auto rounded-xl border border-navy-100">
                <table className="w-full min-w-[640px] text-sm">
                  <thead className="sticky top-0 bg-navy-50 text-left text-xs uppercase tracking-wide text-navy-500">
                    <tr>
                      <th className="px-3 py-2">Line</th>
                      <th className="px-3 py-2">Question</th>
                      <th className="px-3 py-2">Scope</th>
                      <th className="px-3 py-2">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-navy-100">
                    {rows.map((r) => (
                      <tr key={r.line} className={r.errors.length ? "bg-danger-50/40" : undefined}>
                        <td className="px-3 py-2 tabular-nums text-navy-500">{r.line}</td>
                        <td className="max-w-[320px] px-3 py-2">
                          <span className="line-clamp-2 text-navy-800">{r.data.text || "—"}</span>
                        </td>
                        <td className="px-3 py-2 text-navy-600">
                          {r.data.scope} · {r.data.subtopic}
                        </td>
                        <td className="px-3 py-2">
                          {r.errors.length ? (
                            <span className="flex items-start gap-1.5 text-danger-700">
                              <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {r.errors.join("; ")}
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 text-success-700">
                              <CheckCircle2 className="h-4 w-4" /> Ready
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setRows(null);
                    setFile(null);
                    if (input.current) input.current.value = "";
                  }}
                >
                  Clear
                </Button>
                <Button onClick={runImport} loading={importing} disabled={valid === 0}>
                  Import {valid} {valid === 1 ? "question" : "questions"}
                </Button>
              </div>
            </CardBody>
          </Card>
        )}
      </div>
    </RequirePermission>
  );
}
