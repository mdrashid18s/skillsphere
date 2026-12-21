"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, ChevronRight, FileQuestion, GraduationCap, Layers, Pencil, Plus, School, Trash2, Trophy } from "lucide-react";
import type { AdminBoard, AdminClass, AdminExam, AdminSubject, AdminTopic, CatalogPayloads, CatalogType } from "@/types/admin";
import { ApiError } from "@/types/api";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { RequirePermission } from "@/components/admin/AdminShell";
import { StatusToggleButton } from "@/components/admin/StatusToggleButton";
import { BoardForm, ClassForm, ExamForm, NameForm, SUBJECT_ICONS, SubjectForm, type FormErrors } from "@/components/admin/CatalogForms";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { SelectMenu } from "@/components/common/SelectMenu";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { DEMO_MODE } from "@/utils/config";
import { cn } from "@/utils/cn";

type Tab = "classes" | "exams" | "boards" | "subjects";

type Dialog =
  | { kind: "classes"; item?: AdminClass }
  | { kind: "exams"; item?: AdminExam }
  | { kind: "boards"; item?: AdminBoard }
  | { kind: "subjects"; item?: AdminSubject }
  | { kind: "topics"; item?: AdminTopic; subject: AdminSubject };

const LABEL: Record<CatalogType, string> = { classes: "Class", exams: "Entrance exam", boards: "Board", subjects: "Subject", topics: "Topic" };

function IconButton({ label, onClick, danger, children }: { label: string; onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className={cn("grid h-8 w-8 place-items-center rounded-lg text-navy-400 transition", danger ? "hover:bg-danger-50 hover:text-danger-600" : "hover:bg-navy-100 hover:text-navy-900")}>
      {children}
    </button>
  );
}

function SubjectChips({ ids, subjects }: { ids: string[]; subjects: AdminSubject[] }) {
  const names = ids.map((id) => subjects.find((s) => s.id === id)).filter(Boolean) as AdminSubject[];
  if (!names.length) return <p className="text-xs text-warning-700">No subjects assigned</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {names.map((s) => {
        const Icon = SUBJECT_ICONS[s.icon] ?? BookOpen;
        return (
          <span key={s.id} className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-2 py-0.5 text-xs font-medium text-navy-700 ring-1 ring-inset ring-navy-100">
            <Icon className="h-3 w-3 text-primary-600" />
            {s.name}
          </span>
        );
      })}
    </div>
  );
}

export default function AdminCatalogPage() {
  const toast = useToast();
  const { data, setData, loading, error, reload } = useAsync(() => adminService.catalog(), []);
  const [tab, setTab] = useState<Tab>("classes");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [deleting, setDeleting] = useState<{ type: CatalogType; id: string; name: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<FormErrors>({});
  const [subjectId, setSubjectId] = useState<string | null>(null);

  // Subjects belong to one class or exam: the Subjects tab shows one owner at a time.
  const [owner, setOwner] = useState("");
  const ownerOf = (s: AdminSubject) => (s.classId ? `class:${s.classId}` : `exam:${s.examId}`);
  const visibleSubjects = useMemo(() => (data?.subjects ?? []).filter((s) => ownerOf(s) === owner), [data, owner]);
  useEffect(() => {
    if (data && !owner) setOwner(data.classes[0] ? `class:${data.classes[0].id}` : data.exams[0] ? `exam:${data.exams[0].id}` : "");
  }, [data, owner]);
  useEffect(() => {
    if (!subjectId || !visibleSubjects.some((s) => s.id === subjectId)) setSubjectId(visibleSubjects[0]?.id ?? null);
  }, [visibleSubjects, subjectId]);

  const subject = useMemo(() => data?.subjects.find((s) => s.id === subjectId) ?? null, [data, subjectId]);

  const openDialog = (d: Dialog) => {
    setFormErrors({});
    setDialog(d);
  };

  const save = async <T extends CatalogType>(type: T, payload: CatalogPayloads[T], id?: string) => {
    setSaving(true);
    setFormErrors({});
    try {
      const next = await adminService.saveCatalogItem(type, payload, id);
      setData(next);
      toast.success(`${LABEL[type]} ${id ? "updated" : "added"}`, DEMO_MODE ? "Demo mode: kept for this session only." : undefined);
      setDialog(null);
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) {
        setFormErrors(Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k.split(".")[0], v[0]])));
      } else toast.error(`Couldn’t save the ${LABEL[type].toLowerCase()}`, e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  // Active / Inactive in one click; inactive items stay (questions and tests keep them) but students don't see them.
  const [toggling, setToggling] = useState<string | null>(null);
  const toggleStatus = async (type: CatalogType, id: string, name: string, isActive: boolean) => {
    const key = `${type}:${id}`;
    if (toggling === key) return;
    setToggling(key);
    try {
      setData(await adminService.setCatalogStatus(type, id, !isActive));
      toast.success(isActive ? `${name} marked Inactive` : `${name} marked Active`, isActive ? "Hidden from students." : "Visible to students.");
    } catch (e) {
      toast.error("Couldn't update status", e instanceof Error ? e.message : undefined);
    } finally {
      setToggling(null);
    }
  };
  const statusButton = (type: CatalogType, id: string, name: string, isActive: boolean) => (
    <StatusToggleButton
      active={isActive}
      busy={toggling === `${type}:${id}`}
      ariaLabel={isActive ? `Mark ${name} Inactive` : `Mark ${name} Active`}
      onToggle={() => void toggleStatus(type, id, name, isActive)}
    />
  );

  const remove = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      setData(await adminService.deleteCatalogItem(deleting.type, deleting.id));
      toast.success(`${LABEL[deleting.type]} deleted`);
      setDeleting(null);
    } catch (e) {
      toast.error("Couldn’t delete", e instanceof Error ? e.message : undefined);
      setDeleting(null);
    } finally {
      setSaving(false);
    }
  };

  const tabs: { k: Tab; label: string; icon: typeof School; n: number }[] = [
    { k: "classes", label: "Classes", icon: GraduationCap, n: data?.classes.length ?? 0 },
    { k: "exams", label: "Entrance exams", icon: Trophy, n: data?.exams.length ?? 0 },
    { k: "boards", label: "Boards", icon: School, n: data?.boards.length ?? 0 },
    { k: "subjects", label: "Subjects & topics", icon: Layers, n: data?.subjects.length ?? 0 },
  ];

  const addLabel: Record<Tab, string> = { classes: "Add class", exams: "Add exam", boards: "Add board", subjects: "Add subject" };

  return (
    <RequirePermission perm="catalog">
      <PageHeader
        title="Catalog"
        description="Classes, exams, subjects and topics."
        action={
          data && (
            <Button size="sm" leftIcon={<Plus className="h-4 w-4" />} onClick={() => openDialog({ kind: tab })}>
              {addLabel[tab]}
            </Button>
          )
        }
      />

      <div role="tablist" aria-label="Catalog sections" className="mb-3.5 flex flex-wrap gap-1 rounded-2xl border border-navy-100 bg-white p-1.5 shadow-card sm:mb-5">
        {tabs.map((t) => (
          <button key={t.k} role="tab" aria-selected={tab === t.k} onClick={() => setTab(t.k)} className={cn("relative flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition", tab === t.k ? "text-white" : "text-navy-600 hover:bg-navy-50")}>
            {tab === t.k && <motion.span layoutId="catalog-tab" className="absolute inset-0 rounded-xl bg-primary-700" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <t.icon className="relative h-4 w-4" />
            <span className="relative">{t.label}</span>
            <span className={cn("relative rounded-full px-1.5 text-xs tabular-nums", tab === t.k ? "bg-white/20" : "bg-navy-100 text-navy-500")}>{t.n}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <CardSkeleton label="Loading catalog…" lines={10} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn’t load the catalog."} onRetry={reload} />
      ) : (
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }}>
            {/* ------------------------------------------------------------ classes */}
            {tab === "classes" &&
              (data.classes.length ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {data.classes.map((c) => (
                    <Card key={c.id} className={cn("p-4 sm:p-5", !c.isActive && "opacity-70")}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-11 w-11 place-items-center rounded-xl icon-chip font-display text-lg font-bold">{c.level}</span>
                          <div>
                            <p className="font-display font-semibold text-navy-900">{c.name}</p>
                            <p className="text-xs text-navy-500">
                              <FileQuestion className="mr-1 inline h-3 w-3" />
                              {c.questionCount} questions
                            </p>
                          </div>
                        </div>
                        <div className="flex">
                          <IconButton label={`Edit ${c.name}`} onClick={() => openDialog({ kind: "classes", item: c })}>
                            <Pencil className="h-4 w-4" />
                          </IconButton>
                          <IconButton label={`Delete ${c.name}`} danger onClick={() => setDeleting({ type: "classes", id: c.id, name: c.name })}>
                            <Trash2 className="h-4 w-4" />
                          </IconButton>
                        </div>
                      </div>
                      <div className="mt-4">
                        <SubjectChips ids={c.subjectIds} subjects={data.subjects} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {statusButton("classes", c.id, c.name, c.isActive)}
                        {!c.isActive && <span className="text-xs text-navy-500">Hidden from students</span>}
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <Card>
                  <EmptyState icon={<GraduationCap className="h-5 w-5" />} title="No classes yet" action={<Button onClick={() => openDialog({ kind: "classes" })}>Add class</Button>} />
                </Card>
              ))}

            {/* -------------------------------------------------------------- exams */}
            {tab === "exams" &&
              (data.exams.length ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {data.exams.map((e) => (
                    <Card key={e.id} className={cn("p-4 sm:p-5", !e.isActive && "opacity-70")}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent-400 text-white">
                            <Trophy className="h-5 w-5" />
                          </span>
                          <div>
                            <p className="font-display font-semibold text-navy-900">{e.shortName}</p>
                            <p className="text-xs text-navy-500">
                              {e.name}
                              {e.conductedBy ? ` · ${e.conductedBy}` : ""}
                            </p>
                          </div>
                        </div>
                        <div className="flex">
                          <IconButton label={`Edit ${e.shortName}`} onClick={() => openDialog({ kind: "exams", item: e })}>
                            <Pencil className="h-4 w-4" />
                          </IconButton>
                          <IconButton label={`Delete ${e.shortName}`} danger onClick={() => setDeleting({ type: "exams", id: e.id, name: e.shortName })}>
                            <Trash2 className="h-4 w-4" />
                          </IconButton>
                        </div>
                      </div>
                      {e.description && <p className="mt-3 text-sm text-navy-600">{e.description}</p>}
                      <div className="mt-4">
                        <SubjectChips ids={e.subjectIds} subjects={data.subjects} />
                      </div>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-navy-500">
                        <span className="inline-flex items-center gap-1">
                          <FileQuestion className="h-3 w-3" /> {e.questionCount} questions
                        </span>
                        <span className="ml-auto">{statusButton("exams", e.id, e.shortName, e.isActive)}</span>
                      </div>
                    </Card>
                  ))}
                </div>
              ) : (
                <Card>
                  <EmptyState icon={<Trophy className="h-5 w-5" />} title="No entrance exams yet" action={<Button onClick={() => openDialog({ kind: "exams" })}>Add exam</Button>} />
                </Card>
              ))}

            {/* ------------------------------------------------------------- boards */}
            {tab === "boards" &&
              (data.boards.length ? (
                <Card className="divide-y divide-navy-100">
                  {data.boards.map((b) => (
                    <div key={b.id} className={cn("flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-5", !b.isActive && "bg-navy-50/50")}>
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl icon-chip">
                        <School className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-navy-900">{b.name}</p>
                        {b.description && <p className="truncate text-sm text-navy-500">{b.description}</p>}
                      </div>
                      {statusButton("boards", b.id, b.name, b.isActive)}
                      <IconButton label={`Edit ${b.name}`} onClick={() => openDialog({ kind: "boards", item: b })}>
                        <Pencil className="h-4 w-4" />
                      </IconButton>
                      <IconButton label={`Delete ${b.name}`} danger onClick={() => setDeleting({ type: "boards", id: b.id, name: b.name })}>
                        <Trash2 className="h-4 w-4" />
                      </IconButton>
                    </div>
                  ))}
                </Card>
              ) : (
                <Card>
                  <EmptyState icon={<School className="h-5 w-5" />} title="No boards yet" action={<Button onClick={() => openDialog({ kind: "boards" })}>Add board</Button>} />
                </Card>
              ))}

            {/* ------------------------------------------------ subjects & topics */}
            {tab === "subjects" && (
              <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
                <Card className="h-fit p-2">
                  <div className="px-2 pb-2 pt-1">
                    <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-navy-400">Class / exam</span>
                    <SelectMenu
                      size="sm"
                      ariaLabel="Class or exam"
                      value={owner}
                      onChange={setOwner}
                      options={[
                        ...data.classes.map((c) => ({ value: `class:${c.id}`, label: c.name, hint: "Class" })),
                        ...data.exams.map((x) => ({ value: `exam:${x.id}`, label: x.name, hint: "Exam" })),
                      ]}
                    />
                  </div>
                  {visibleSubjects.length === 0 && <p className="p-4 text-sm text-navy-500">No subjects for this class / exam yet.</p>}
                  {visibleSubjects.map((s) => {
                    const Icon = SUBJECT_ICONS[s.icon] ?? BookOpen;
                    const on = s.id === subjectId;
                    return (
                      <button key={s.id} onClick={() => setSubjectId(s.id)} aria-current={on || undefined} className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition", on ? "bg-primary-50 ring-1 ring-primary-100" : "hover:bg-navy-50")}>
                        <span className={cn("grid h-9 w-9 place-items-center rounded-lg", on ? "bg-primary-700 text-white" : "bg-navy-50 text-navy-600")}>
                          <Icon className="h-4 w-4" />
                        </span>
                        <span className={cn("min-w-0 flex-1", s.isActive === false && "opacity-60")}>
                          <span className="block truncate text-sm font-semibold text-navy-900">{s.name}</span>
                          <span className="block text-xs text-navy-500">
                            {s.topics.length} topics · {s.questionCount} questions
                            {s.isActive === false && " · Inactive"}
                          </span>
                        </span>
                        <ChevronRight className={cn("h-4 w-4", on ? "text-primary-600" : "text-navy-300")} />
                      </button>
                    );
                  })}
                </Card>

                {subject ? (
                  <div>
                    <Card className="mb-4 flex flex-wrap items-center justify-between gap-3 p-5">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-royal-600">{subject.ownerName}</p>
                        <p className="font-display text-lg font-bold text-navy-900">{subject.name}</p>
                        <p className="text-sm text-navy-500">
                          {`${subject.topics.length} topics · ${subject.questionCount} questions`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {statusButton("subjects", subject.id, subject.name, subject.isActive !== false)}
                        <Button size="sm" variant="outline" leftIcon={<Pencil className="h-3.5 w-3.5" />} onClick={() => openDialog({ kind: "subjects", item: subject })}>
                          Edit
                        </Button>
                        <Button size="sm" variant="outline" leftIcon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setDeleting({ type: "subjects", id: subject.id, name: subject.name })}>
                          Delete
                        </Button>
                        <Button size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => openDialog({ kind: "topics", subject })}>
                          Add topic
                        </Button>
                      </div>
                    </Card>

                    {subject.topics.length === 0 ? (
                      <Card>
                        <EmptyState icon={<Layers className="h-5 w-5" />} title="No topics yet" description="Add a topic. Questions and tests are per topic." action={<Button onClick={() => openDialog({ kind: "topics", subject })}>Add topic</Button>} />
                      </Card>
                    ) : (
                      // One row per topic: questions and tests are per topic (no subtopics).
                      <Card className="overflow-hidden">
                        <ul className="divide-y divide-navy-100">
                          {subject.topics.map((t) => (
                            <li key={t.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 py-3", t.isActive === false && "bg-navy-50/50")}>
                              <span className={cn("h-2 w-2 shrink-0 rounded-full", t.isActive === false ? "bg-navy-300" : "bg-royal-500")} />
                              <span className="min-w-0 flex-1 truncate font-semibold text-navy-900">{t.name}</span>
                              <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums", t.questionCount ? "bg-success-50 text-success-700" : "bg-warning-50 text-warning-700")}>
                                {`${t.questionCount} ${t.questionCount === 1 ? "question" : "questions"}`}
                              </span>
                              {statusButton("topics", t.id, t.name, t.isActive !== false)}
                              <IconButton label={`Rename ${t.name}`} onClick={() => openDialog({ kind: "topics", item: t, subject })}>
                                <Pencil className="h-4 w-4" />
                              </IconButton>
                              <IconButton label={`Delete ${t.name}`} danger onClick={() => setDeleting({ type: "topics", id: t.id, name: t.name })}>
                                <Trash2 className="h-4 w-4" />
                              </IconButton>
                            </li>
                          ))}
                        </ul>
                      </Card>
                    )}
                  </div>
                ) : (
                  <Card>
                    <EmptyState icon={<BookOpen className="h-5 w-5" />} title="No subjects yet" action={<Button onClick={() => openDialog({ kind: "subjects" })}>Add subject</Button>} />
                  </Card>
                )}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      )}

      {/* --------------------------------------------------------------- dialogs */}
      {data && (
        <Modal
          open={!!dialog}
          onClose={() => !saving && setDialog(null)}
          locked={saving}
          size={dialog?.kind === "classes" || dialog?.kind === "exams" ? "lg" : "md"}
          title={dialog ? `${dialog.item ? "Edit" : "Add"} ${LABEL[dialog.kind].toLowerCase()}` : ""}
        >
          {dialog?.kind === "classes" && <ClassForm initial={dialog.item} saving={saving} errors={formErrors} onCancel={() => setDialog(null)} onSubmit={(p) => save("classes", p, dialog.item?.id)} />}
          {dialog?.kind === "exams" && <ExamForm initial={dialog.item} saving={saving} errors={formErrors} onCancel={() => setDialog(null)} onSubmit={(p) => save("exams", p, dialog.item?.id)} />}
          {dialog?.kind === "boards" && <BoardForm initial={dialog.item} saving={saving} errors={formErrors} onCancel={() => setDialog(null)} onSubmit={(p) => save("boards", p, dialog.item?.id)} />}
          {dialog?.kind === "subjects" && <SubjectForm initial={dialog.item} classes={data.classes} exams={data.exams} defaultOwner={owner ? { category: owner.startsWith("class:") ? "class" : "entrance", id: owner.split(":")[1] } : undefined} saving={saving} errors={formErrors} onCancel={() => setDialog(null)} onSubmit={(p) => save("subjects", p, dialog.item?.id)} />}
          {dialog?.kind === "topics" && (
            <NameForm
              label="Topic name"
              placeholder="e.g. Thermodynamics"
              initial={dialog.item?.name}
              context={<p className="text-sm text-navy-500">Subject: <span className="font-semibold text-navy-800">{dialog.subject.name}</span></p>}
              saving={saving}
              errors={formErrors}
              onCancel={() => setDialog(null)}
              onSubmit={(name) => save("topics", dialog.item ? { name } : { name, subjectId: dialog.subject.id }, dialog.item?.id)}
            />
          )}
        </Modal>
      )}

      <Modal
        open={!!deleting}
        onClose={() => !saving && setDeleting(null)}
        locked={saving}
        size="sm"
        title={deleting ? `Delete “${deleting.name}”?` : ""}
        description={deleting?.type === "subjects" ? "Its topics are deleted too. Items used by questions or tests can’t be deleted — mark them inactive instead." : "Items used by questions or tests can’t be deleted."}
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove} loading={saving}>
              Delete
            </Button>
          </>
        }
      />
    </RequirePermission>
  );
}
