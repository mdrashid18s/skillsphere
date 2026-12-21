"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Atom, BookOpen, Dna, FlaskConical, Microscope, Sigma } from "lucide-react";
import type { AdminBoard, AdminClass, AdminExam, AdminSubject, CatalogPayloads, SubjectIcon } from "@/types/admin";
import { Button } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { SelectMenu } from "@/components/common/SelectMenu";
import { cn } from "@/utils/cn";

export type FormErrors = Record<string, string | undefined>;

export const SUBJECT_ICONS: Record<SubjectIcon, typeof Atom> = { atom: Atom, flask: FlaskConical, sigma: Sigma, dna: Dna, microscope: Microscope, book: BookOpen };

interface Common {
  saving: boolean;
  errors: FormErrors;
  onCancel: () => void;
}

function Footer({ saving, onCancel, label }: { saving: boolean; onCancel: () => void; label: string }) {
  return (
    <div className="flex flex-col-reverse gap-2 border-t border-navy-100 pt-4 sm:flex-row sm:justify-end">
      <Button variant="outline" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button type="submit" loading={saving}>
        {label}
      </Button>
    </div>
  );
}

function ActiveToggle({ value, onChange, hint }: { value: boolean; onChange: (v: boolean) => void; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-navy-100 p-3.5">
      <span>
        <span className="block text-sm font-semibold text-navy-900">Visible to students</span>
        <span className="block text-xs text-navy-500">{hint}</span>
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" role="switch" checked={value} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="h-6 w-11 rounded-full bg-navy-200 transition peer-checked:bg-primary-700 peer-focus-visible:ring-4 peer-focus-visible:ring-primary-100" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

function OwnedSubjectsNote({ what }: { what: "class" | "exam" }) {
  return (
    <p className="rounded-xl bg-surface px-3.5 py-2.5 text-xs text-navy-500">
      Add this {what}&rsquo;s subjects from the &ldquo;Subjects &amp; topics&rdquo; tab. Each {what} has its own subjects and topics.
    </p>
  );
}

/* ----------------------------------------------------------------- forms */

export function ClassForm({ initial, onSubmit, ...c }: Common & { initial?: AdminClass; onSubmit: (p: CatalogPayloads["classes"]) => void }) {
  const [v, setV] = useState<CatalogPayloads["classes"]>({ name: initial?.name ?? "", level: initial?.level ?? 6, isActive: initial?.isActive ?? true });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ ...v, name: v.name.trim() });
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
        <Field label="Class name" placeholder="e.g. Class 9" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={c.errors.name} data-autofocus />
        <Field label="Level" type="number" min={1} max={12} value={v.level} onChange={(e) => setV({ ...v, level: Number(e.target.value) })} error={c.errors.level} hint="1–12, unique" />
      </div>
      <OwnedSubjectsNote what="class" />
      <ActiveToggle value={v.isActive} onChange={(x) => setV({ ...v, isActive: x })} hint="Inactive classes are hidden from the test wizard." />
      <Footer saving={c.saving} onCancel={c.onCancel} label={initial ? "Save class" : "Add class"} />
    </form>
  );
}

export function ExamForm({ initial, onSubmit, ...c }: Common & { initial?: AdminExam; onSubmit: (p: CatalogPayloads["exams"]) => void }) {
  const [v, setV] = useState<CatalogPayloads["exams"]>({
    name: initial?.name ?? "",
    shortName: initial?.shortName ?? "",
    conductedBy: initial?.conductedBy ?? "",
    description: initial?.description ?? "",
    isActive: initial?.isActive ?? true,
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ ...v, name: v.name.trim(), shortName: v.shortName.trim(), conductedBy: v.conductedBy?.trim() || null, description: v.description?.trim() || null });
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" placeholder="e.g. NEET UG" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={c.errors.name} data-autofocus />
        <Field label="Short name" placeholder="e.g. NEET" value={v.shortName} onChange={(e) => setV({ ...v, shortName: e.target.value })} error={c.errors.shortName} hint="Shown on cards and test titles" />
        <Field label="Conducted by" placeholder="e.g. NTA" value={v.conductedBy ?? ""} onChange={(e) => setV({ ...v, conductedBy: e.target.value })} error={c.errors.conductedBy} />
        <Field label="Description" placeholder="One line for students" value={v.description ?? ""} onChange={(e) => setV({ ...v, description: e.target.value })} error={c.errors.description} />
      </div>
      <OwnedSubjectsNote what="exam" />
      <ActiveToggle value={v.isActive} onChange={(x) => setV({ ...v, isActive: x })} hint="Inactive exams are hidden from the test wizard." />
      <Footer saving={c.saving} onCancel={c.onCancel} label={initial ? "Save exam" : "Add exam"} />
    </form>
  );
}

export function BoardForm({ initial, onSubmit, ...c }: Common & { initial?: AdminBoard; onSubmit: (p: CatalogPayloads["boards"]) => void }) {
  const [v, setV] = useState<CatalogPayloads["boards"]>({ name: initial?.name ?? "", description: initial?.description ?? "", isActive: initial?.isActive ?? true });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ ...v, name: v.name.trim(), description: v.description?.trim() || null });
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Field label="Board name" placeholder="e.g. CBSE" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={c.errors.name} data-autofocus />
      <Field label="Description" placeholder="e.g. Central Board of Secondary Education" value={v.description ?? ""} onChange={(e) => setV({ ...v, description: e.target.value })} error={c.errors.description} />
      <ActiveToggle value={v.isActive} onChange={(x) => setV({ ...v, isActive: x })} hint="Inactive boards are hidden from the test wizard." />
      <Footer saving={c.saving} onCancel={c.onCancel} label={initial ? "Save board" : "Add board"} />
    </form>
  );
}

/** A subject belongs to one class or one entrance exam, chosen when it is created. */
export function SubjectForm({
  initial,
  classes,
  exams,
  defaultOwner,
  onSubmit,
  ...c
}: Common & {
  initial?: AdminSubject;
  classes: AdminClass[];
  exams: AdminExam[];
  defaultOwner?: { category: "class" | "entrance"; id: string };
  onSubmit: (p: CatalogPayloads["subjects"]) => void;
}) {
  const [v, setV] = useState<CatalogPayloads["subjects"]>({
    name: initial?.name ?? "",
    icon: initial?.icon ?? "book",
    description: initial?.description ?? "",
    isActive: initial?.isActive ?? true,
    category: defaultOwner?.category ?? "class",
    classId: defaultOwner?.category === "class" ? defaultOwner.id : (classes[0]?.id ?? null),
    examId: defaultOwner?.category === "entrance" ? defaultOwner.id : (exams[0]?.id ?? null),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const base = { name: v.name.trim(), icon: v.icon, description: v.description?.trim() || null, isActive: v.isActive };
    onSubmit(initial ? base : { ...base, category: v.category, classId: v.category === "class" ? v.classId : null, examId: v.category === "entrance" ? v.examId : null });
  };
  const select = "h-11 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-900";
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {initial ? (
        <p className="rounded-xl bg-surface px-3.5 py-2.5 text-sm text-navy-600">
          Belongs to <b className="text-navy-900">{initial.ownerName ?? "—"}</b>
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-navy-700">Belongs to</span>
            <SelectMenu
              value={v.category ?? "class"}
              onChange={(val) => setV({ ...v, category: val as "class" | "entrance" })}
              ariaLabel="Belongs to"
              className="w-full"
              buttonClassName="h-11 rounded-xl border-navy-200 font-normal"
              options={[
                { value: "class", label: "A class" },
                { value: "entrance", label: "An entrance exam" },
              ]}
            />
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-medium text-navy-700">{v.category === "class" ? "Class" : "Exam"}</span>
            {v.category === "class" ? (
              <SelectMenu
                value={v.classId ?? ""}
                onChange={(val) => setV({ ...v, classId: val })}
                ariaLabel="Class"
                className="w-full"
                buttonClassName="h-11 rounded-xl border-navy-200 font-normal"
                options={classes.map((x) => ({ value: x.id, label: x.name }))}
              />
            ) : (
              <SelectMenu
                value={v.examId ?? ""}
                onChange={(val) => setV({ ...v, examId: val })}
                ariaLabel="Exam"
                className="w-full"
                buttonClassName="h-11 rounded-xl border-navy-200 font-normal"
                options={exams.map((x) => ({ value: x.id, label: x.name }))}
              />
            )}
            {(c.errors.classId || c.errors.examId) && <span className="mt-1.5 block text-[13px] text-danger-600">{c.errors.classId ?? c.errors.examId}</span>}
          </div>
        </div>
      )}
      <Field label="Subject name" placeholder="e.g. Physics" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={c.errors.name} data-autofocus />
      <Field label="Description" placeholder="Optional, one line" value={v.description ?? ""} onChange={(e) => setV({ ...v, description: e.target.value })} error={c.errors.description} />
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium text-navy-700">Icon</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(SUBJECT_ICONS) as SubjectIcon[]).map((k) => {
            const Icon = SUBJECT_ICONS[k];
            const on = v.icon === k;
            return (
              <button type="button" key={k} onClick={() => setV({ ...v, icon: k })} aria-pressed={on} aria-label={k} className={cn("grid h-11 w-11 place-items-center rounded-xl border transition", on ? "border-primary-600 bg-primary-700 text-white" : "border-navy-200 text-navy-600 hover:bg-navy-50")}>
                <Icon className="h-5 w-5" />
              </button>
            );
          })}
        </div>
      </fieldset>
      <ActiveToggle value={v.isActive ?? true} onChange={(x) => setV({ ...v, isActive: x })} hint="Inactive subjects are hidden from the test wizard." />
      <Footer saving={c.saving} onCancel={c.onCancel} label={initial ? "Save subject" : "Add subject"} />
    </form>
  );
}

export function NameForm({ label, initial, placeholder, onSubmit, context, ...c }: Common & { label: string; initial?: string; placeholder: string; context?: ReactNode; onSubmit: (name: string) => void }) {
  const [name, setName] = useState(initial ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(name.trim());
      }}
      noValidate
      className="space-y-4"
    >
      {context}
      <Field label={label} placeholder={placeholder} value={name} onChange={(e) => setName(e.target.value)} error={c.errors.name} data-autofocus />
      <Footer saving={c.saving} onCancel={c.onCancel} label={initial ? "Save" : "Add"} />
    </form>
  );
}
