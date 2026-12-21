"use client";

import { useMemo, useRef, useState } from "react";
import { BookOpenText, FileText, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { adminNotesService, type NoteInput, type NoteItem } from "@/services/extras.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable } from "@/components/admin/DataTable";
import { SelectMenu } from "@/components/common/SelectMenu";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { StatusToggleButton } from "@/components/admin/StatusToggleButton";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { RichText } from "@/components/common/RichText";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { ApiError } from "@/types/api";
import type { AdminCatalog } from "@/types/admin";
import { cn } from "@/utils/cn";

const input = "h-10 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm outline-none focus:border-navy-400";
const label = "mb-1.5 block text-sm font-medium text-navy-700";

/** owner value "class:12" / "entrance:3" */
const ownerOf = (n: Pick<NoteItem, "category" | "classId" | "examId">) => (n.category === "class" ? `class:${n.classId}` : `entrance:${n.examId}`);

function NoteForm({ catalog, initial, onSaved, onCancel }: { catalog: AdminCatalog; initial?: NoteItem; onSaved: (n: NoteItem) => void; onCancel: () => void }) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [owner, setOwner] = useState(initial ? ownerOf(initial) : "");
  const [subjectId, setSubjectId] = useState(initial?.subjectId ?? "");
  const [topicId, setTopicId] = useState(initial?.topicId ?? "");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [removeFile, setRemoveFile] = useState(false);
  const [isFree, setIsFree] = useState(initial?.isFree ?? false);
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);
  const [order, setOrder] = useState(String(initial?.displayOrder ?? 0));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);

  const [category, ownerId] = owner.split(":") as ["class" | "entrance" | "", string];
  const subjects = useMemo(() => catalog.subjects.filter((s) => (category === "class" ? s.classId === ownerId : category === "entrance" ? s.examId === ownerId : false)), [catalog, category, ownerId]);
  const topics = subjects.find((s) => s.id === subjectId)?.topics ?? [];
  const hasFile = !!file || (!!initial?.hasFile && !removeFile);

  const save = async () => {
    const er: Record<string, string> = {};
    if (!category) er.owner = "Choose the class or exam.";
    if (title.trim().length < 2) er.title = "Give the notes a title.";
    if (!body.trim() && !hasFile) er.body = "Write the notes or upload a PDF.";
    if (file && file.size > 20 * 1024 * 1024) er.file = "The PDF must be 20 MB or smaller.";
    setErrors(er);
    if (Object.keys(er).length) return;
    const payload: NoteInput = {
      category: category as "class" | "entrance",
      classId: category === "class" ? ownerId : null,
      examId: category === "entrance" ? ownerId : null,
      subjectId: subjectId || null,
      topicId: topicId || null,
      title: title.trim(),
      body,
      file,
      removeFile,
      isFree,
      isActive,
      displayOrder: Number(order) || 0,
    };
    setBusy(true);
    try {
      onSaved(await adminNotesService.save(payload, initial?.id));
      toast.success(initial ? "Notes updated" : "Notes added");
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) setErrors(Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k === "classId" || k === "examId" ? "owner" : k, v[0]])));
      else toast.error("Couldn't save the notes", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <span className={label}>Class or exam</span>
          <SelectMenu
            size="sm"
            ariaLabel="Class or exam"
            value={owner}
            onChange={(v) => {
              setOwner(v);
              setSubjectId("");
              setTopicId("");
            }}
            buttonClassName={errors.owner ? "border-danger-500" : undefined}
            options={[
              { value: "", label: "Choose…" },
              ...catalog.exams.map((x) => ({ value: `entrance:${x.id}`, label: x.shortName, hint: "Exam" })),
              ...[...catalog.classes].sort((a, b) => a.level - b.level).map((x) => ({ value: `class:${x.id}`, label: x.name, hint: "Class" })),
            ]}
          />
          {errors.owner && <p className="mt-1 text-xs text-danger-600">{errors.owner}</p>}
        </div>
        <div>
          <span className={label}>Subject (optional)</span>
          <SelectMenu
            size="sm"
            ariaLabel="Subject"
            value={subjectId}
            onChange={(v) => {
              setSubjectId(v);
              setTopicId("");
            }}
            className={cn(!subjects.length && "pointer-events-none opacity-60")}
            options={[
              { value: "", label: "All subjects" },
              ...subjects.map((s) => ({ value: s.id, label: s.name })),
            ]}
          />
          {errors.subjectId && <p className="mt-1 text-xs text-danger-600">{errors.subjectId}</p>}
        </div>
        <div>
          <span className={label}>Chapter / topic (optional)</span>
          <SelectMenu
            size="sm"
            ariaLabel="Chapter / topic"
            value={topicId}
            onChange={setTopicId}
            className={cn(!topics.length && "pointer-events-none opacity-60")}
            options={[
              { value: "", label: "Whole subject" },
              ...topics.map((t) => ({ value: t.id, label: t.name })),
            ]}
          />
        </div>
      </div>

      <div>
        <label className={label} htmlFor="nf-title">Title</label>
        <input id="nf-title" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Laws of Motion: summary and formulas" className={cn(input, errors.title && "border-danger-500")} />
        {errors.title && <p className="mt-1 text-xs text-danger-600">{errors.title}</p>}
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-sm font-medium text-navy-700" htmlFor="nf-body">Notes text</label>
          <button type="button" onClick={() => setPreview((p) => !p)} className="text-xs font-semibold text-primary-700 hover:underline">
            {preview ? "Edit" : "Preview"}
          </button>
        </div>
        {preview ? (
          <div className="max-h-72 min-h-[10rem] overflow-y-auto rounded-xl border border-navy-200 bg-surface p-3.5 text-sm text-navy-800">
            <RichText as="div" text={body || "Nothing written yet."} />
          </div>
        ) : (
          <textarea id="nf-body" rows={8} value={body} onChange={(e) => setBody(e.target.value)} placeholder={"Write the notes here. Formulas between $ signs, e.g. $v = u + at$."} className={cn("w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-navy-400", errors.body ? "border-danger-500" : "border-navy-200")} />
        )}
        {errors.body && <p className="mt-1 text-xs text-danger-600">{errors.body}</p>}
      </div>

      <div className="rounded-2xl border border-dashed border-navy-200 p-4">
        <input ref={fileRef} type="file" accept="application/pdf" className="hidden" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setRemoveFile(false); }} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2 text-sm text-navy-700">
            <FileText className="h-4 w-4 shrink-0 text-navy-400" />
            <span className="truncate">{file ? file.name : initial?.hasFile && !removeFile ? initial.fileName : "PDF (optional, up to 20 MB)"}</span>
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" leftIcon={<Upload className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>
              {hasFile ? "Replace PDF" : "Upload PDF"}
            </Button>
            {hasFile && (
              <Button size="sm" variant="ghost" onClick={() => { setFile(null); setRemoveFile(true); if (fileRef.current) fileRef.current.value = ""; }}>
                Remove
              </Button>
            )}
          </div>
        </div>
        {errors.file && <p className="mt-1 text-xs text-danger-600">{errors.file}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="flex items-center gap-2 text-sm text-navy-700">
          <input type="checkbox" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} className="h-4 w-4 rounded border-navy-300" /> Free for every student (sample notes)
        </label>
        <label className="flex items-center gap-2 text-sm text-navy-700">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 rounded border-navy-300" /> Visible to students
        </label>
        <label className="flex items-center gap-2 text-sm text-navy-700">
          Order <input type="number" min={0} value={order} onChange={(e) => setOrder(e.target.value)} className="h-9 w-20 rounded-lg border border-navy-200 px-2 text-sm" />
        </label>
      </div>

      <div className="flex justify-end gap-2 border-t border-navy-100 pt-4">
        <Button variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
        <Button onClick={() => void save()} loading={busy}>{initial ? "Save changes" : "Add notes"}</Button>
      </div>
    </div>
  );
}

/** Study notes for each class / exam. Locked notes open for students with that package; free ones for all. */
export default function AdminNotesPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const catalog = useAsync(() => adminService.catalog(), []);
  const { data, loading, error, reload, setData } = useAsync(() => adminNotesService.list(), []);
  const [q] = usePageSearch("Search title, subject or chapter");
  const [owner, setOwner] = useState("all");
  const [editing, setEditing] = useState<NoteItem | "new" | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const toggleStatus = async (n: NoteItem) => {
    if (togglingId === n.id) return;
    const next = !n.isActive;
    setTogglingId(n.id);
    try {
      const res = await adminNotesService.setStatus(n.id, next);
      setData((prev) => (prev ?? []).map((x) => (x.id === n.id ? { ...x, isActive: res.isActive } : x)));
      toast.success(res.isActive ? "Notes marked Active" : "Notes marked Inactive");
    } catch (e) {
      toast.error("Couldn't update status", e instanceof Error ? e.message : undefined);
    } finally {
      setTogglingId(null);
    }
  };

  const owners = useMemo(() => Array.from(new Set((data ?? []).map((n) => n.ownerName ?? ""))).filter(Boolean).sort(), [data]);
  const rows = useMemo(
    () => (data ?? []).filter((n) => (owner === "all" || n.ownerName === owner) && `${n.title} ${n.subjectName ?? ""} ${n.topicName ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())),
    [data, owner, q],
  );

  const remove = async (n: NoteItem) => {
    const ok = await confirm({ title: "Delete these notes?", message: `"${n.title}" and its PDF will be removed for every student.`, confirmLabel: "Delete", tone: "danger" });
    if (!ok) return;
    try {
      await adminNotesService.remove(n.id);
      setData((prev) => (prev ?? []).filter((x) => x.id !== n.id));
      toast.success("Notes deleted");
    } catch (e) {
      toast.error("Couldn't delete", e instanceof Error ? e.message : undefined);
    }
  };

  return (
    <RequirePermission perm="notes">
      <PageHeader
        title="Notes"
        description="Chapter-wise PDF & notes."
        action={<Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing("new")}>Add notes</Button>}
      />
      <Card>
        <div className="flex items-center justify-end border-b border-navy-100 p-3 sm:p-4">
          <SelectMenu
            size="sm"
            align="right"
            value={owner}
            onChange={setOwner}
            ariaLabel="Class or exam"
            className="w-full sm:w-52"
            options={[
              { value: "all", label: "All classes & exams" },
              ...owners.map((o) => ({ value: o, label: o })),
            ]}
          />
        </div>
        {loading ? (
          <CardSkeleton label="Loading notes…" lines={6} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : (
          <DataTable
            rows={rows}
            rowKey={(n) => n.id}
            empty={<EmptyState icon={<BookOpenText className="h-5 w-5" />} title="No notes yet" description="Add notes for a class or an exam. Students see them on their Notes page." />}
            columns={[
              {
                key: "t",
                header: "Notes",
                className: "max-w-[380px]",
                cell: (n) => (
                  <div>
                    <p className="line-clamp-1 font-medium text-navy-900">{n.title}</p>
                    <p className="mt-0.5 text-xs text-navy-500">{[n.subjectName, n.topicName].filter(Boolean).join(" · ") || "All subjects"}</p>
                  </div>
                ),
              },
              { key: "o", header: "Class / exam", cell: (n) => n.ownerName },
              {
                key: "f",
                header: "Content",
                cell: (n) => (
                  <span className="flex flex-wrap gap-1">
                    {n.excerpt && <Badge>Text</Badge>}
                    {n.hasFile && (
                      <button onClick={() => void adminNotesService.openFile(n).catch(() => toast.error("Couldn't open the PDF"))} className="inline-flex">
                        <Badge tone="primary" icon={<FileText className="h-3 w-3" />}>PDF</Badge>
                      </button>
                    )}
                  </span>
                ),
              },
              { key: "a", header: "Access", cell: (n) => (n.isFree ? <Badge tone="success">Free</Badge> : <Badge tone="accent">Package</Badge>) },
              {
                key: "s",
                header: "Status",
                cell: (n) => (
                  <StatusToggleButton
                    active={n.isActive}
                    busy={togglingId === n.id}
                    ariaLabel={n.isActive ? `Mark ${n.title} Inactive` : `Mark ${n.title} Active`}
                    onToggle={() => void toggleStatus(n)}
                  />
                ),
              },
              {
                key: "x",
                header: "",
                align: "right",
                cell: (n) => (
                  <div className="flex justify-end gap-1">
                    <button onClick={() => setEditing(n)} className="rounded-lg p-2 text-navy-500 hover:bg-navy-100 hover:text-navy-900" aria-label="Edit notes">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => void remove(n)} className="rounded-lg p-2 text-navy-500 hover:bg-danger-50 hover:text-danger-600" aria-label="Delete notes">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ),
              },
            ]}
          />
        )}
      </Card>

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "Add notes" : "Edit notes"} size="lg">
        {editing && catalog.data ? (
          <NoteForm
            catalog={catalog.data}
            initial={editing === "new" ? undefined : editing}
            onCancel={() => setEditing(null)}
            onSaved={(saved) => {
              setData((prev) => (editing === "new" ? [saved, ...(prev ?? [])] : (prev ?? []).map((x) => (x.id === saved.id ? saved : x))));
              setEditing(null);
            }}
          />
        ) : editing && catalog.error ? (
          <ErrorState message={catalog.error.message} onRetry={catalog.reload} />
        ) : (
          editing && <CardSkeleton label="Loading note…" lines={6} className="border-0 p-0 shadow-none" />
        )}
      </Modal>
    </RequirePermission>
  );
}
