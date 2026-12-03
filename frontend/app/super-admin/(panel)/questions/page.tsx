"use client";

import { useEffect, useMemo, useState } from "react";
import { FileQuestion, Flag, ImageIcon, Pencil, Plus, Trash2 } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminReportsService } from "@/services/extras.service";
import type { OptionKey } from "@/types/test";
import { useAuth } from "@/contexts/AuthContext";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import type { AdminQuestion, QuestionPayload } from "@/types/admin";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable, SearchInput, selectSm } from "@/components/admin/DataTable";
import { StatusToggleButton } from "@/components/admin/StatusToggleButton";
import { QuestionForm, type QuestionMedia } from "@/components/admin/QuestionForm";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { PaginationBar } from "@/components/common/Pagination";
import { Card } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { DifficultyBadge } from "@/components/common/Badge";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { DEMO_MODE } from "@/utils/config";

const PER_PAGE = 25;

export default function AdminQuestionsPage() {
  const toast = useToast();
  const catalog = useAsync(() => adminService.catalog(), []);
  const { user } = useAuth();

  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [status, setStatus] = useState("all");
  const [missing, setMissing] = useState<"all" | "hindi" | "explanation">("all");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(PER_PAGE);
  const [editing, setEditing] = useState<AdminQuestion | "new" | null>(null);
  const [deleting, setDeleting] = useState<AdminQuestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Typing waits 350 ms before searching; any filter change goes back to page 1.
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [search, subject, difficulty, status, missing, perPage]);

  /** One page from the server: search and filters run in the database (indexed), not in the browser. */
  const list = useAsync(async () => {
    if (DEMO_MODE) {
      const all = (await adminService.questions()).filter(
        (x) =>
          (!search || x.text.toLowerCase().includes(search.toLowerCase())) &&
          (subject === "all" || x.subjectId === subject) &&
          (difficulty === "all" || x.difficulty === difficulty) &&
          (status === "all" || x.status === status) &&
          (missing === "all" || (missing === "hindi" ? !x.textHi : !x.explanation)),
      );
      return { data: all.slice((page - 1) * perPage, page * perPage), meta: { page, perPage, total: all.length } };
    }
    return adminService.questionPage({
      page,
      perPage,
      search,
      subjectId: subject === "all" ? undefined : subject,
      difficulty: difficulty === "all" ? undefined : difficulty,
      status: status === "all" || status === "reported" ? undefined : status,
      missing: missing === "all" ? undefined : missing,
      reported: status === "reported",
    });
  }, [page, perPage, search, subject, difficulty, status, missing]);
  const { loading, error, reload } = list;
  const data = list.data?.data ?? null;
  const total = list.data?.meta.total ?? 0;
  const setData = (fn: (prev: AdminQuestion[] | null) => AdminQuestion[]) =>
    list.setData((prev) => (prev ? { ...prev, data: fn(prev.data) } : { data: fn(null), meta: { page: 1, perPage: PER_PAGE, total: 1 } }));

  // /super-admin/questions?add=1 opens a blank question modal; ?edit=<id> (from "Reported questions") opens that question.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("add") === "1") {
      window.history.replaceState(null, "", window.location.pathname);
      setEditing("new");
      return;
    }
    const editId = params.get("edit");
    if (!editId || DEMO_MODE) return;
    window.history.replaceState(null, "", window.location.pathname);
    adminService
      .questionPage({ page: 1, id: editId })
      .then((r) => (r.data[0] ? setEditing(r.data[0]) : toast.info("Question not found", "It may have been deleted.")))
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on open
  }, []);

  const subjects = useMemo(
    () => [...(catalog.data?.subjects ?? [])].sort((a, b) => `${a.ownerName ?? ""} ${a.name}`.localeCompare(`${b.ownerName ?? ""} ${b.name}`, undefined, { numeric: true })),
    [catalog.data],
  );
  const rows = data ?? [];
  // Save the question, then its images (they need the question's id). If an image fails, the question
  // stays saved and the form stays open on it, so only the image has to be tried again.
  const save = async (input: QuestionPayload, media: QuestionMedia) => {
    setBusy(true);
    const id = editing && editing !== "new" ? editing.id : undefined;
    let saved: AdminQuestion;
    try {
      saved = await adminService.saveQuestion(input, id);
    } catch (e) {
      toast.error("Couldn’t save the question", e instanceof Error ? e.message : undefined);
      setBusy(false);
      return;
    }
    const put = (q: AdminQuestion) => setData((prev) => (prev?.some((x) => x.id === q.id) ? prev.map((x) => (x.id === q.id ? q : x)) : [q, ...(prev ?? [])]));
    put(saved);
    try {
      if (!DEMO_MODE) {
        if (media.question === "remove") saved = await adminReportsService.deleteQuestionImage(saved.id);
        else if (media.question) saved = await adminReportsService.uploadQuestionImage(saved.id, media.question);
        for (const [k, m] of Object.entries(media.options) as [OptionKey, File | "remove"][]) {
          saved = m === "remove" ? await adminReportsService.deleteOptionImage(saved.id, k) : await adminReportsService.uploadOptionImage(saved.id, k, m);
        }
        put(saved);
      }
      toast.success(id ? "Question updated" : "Question added", DEMO_MODE ? "Demo mode: kept in memory for this session only." : undefined);
      setEditing(null);
    } catch (e) {
      put(saved);
      setEditing(saved);
      toast.error("Question saved, but an image didn’t upload", `${e instanceof Error ? e.message : ""} Add the image again and save.`.trim());
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await adminService.deleteQuestion(deleting.id);
      setData((prev) => (prev ?? []).filter((x) => x.id !== deleting.id));
      toast.success("Question deleted");
      setDeleting(null);
    } catch (e) {
      toast.error("Couldn’t delete", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const toggleQuestionStatus = async (r: AdminQuestion) => {
    if (togglingId === r.id) return;
    const next: AdminQuestion["status"] = r.status === "active" ? "retired" : "active";
    setTogglingId(r.id);
    try {
      const res = await adminService.setQuestionStatus(r.id, next);
      setData((prev) => (prev ?? []).map((x) => (x.id === r.id ? { ...x, status: res.status } : x)));
      toast.success(res.status === "active" ? "Question marked Active" : "Question marked Inactive");
    } catch (e) {
      toast.error("Couldn't update status", e instanceof Error ? e.message : undefined);
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <RequirePermission perm="questions.manage">
      <PageHeader
        title="Question bank"
        description="Add, edit or retire the questions students are served."
        action={<Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setEditing("new")}>Add question</Button>}
      />
      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={q} onChange={setQ} placeholder="Search question text" />
          <div className="flex flex-wrap gap-2">
            <select value={subject} onChange={(e) => setSubject(e.target.value)} className={selectSm} aria-label="Subject">
              <option value="all">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.ownerName ? `${s.ownerName} · ` : ""}
                  {s.name}
                </option>
              ))}
            </select>
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className={selectSm} aria-label="Difficulty">
              <option value="all">All difficulties</option>
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectSm} aria-label="Status">
              <option value="all">Any status</option>
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="retired">Retired</option>
              <option value="reported">Reported by students</option>
            </select>
            <select value={missing} onChange={(e) => setMissing(e.target.value as typeof missing)} className={selectSm} aria-label="Content check">
              <option value="all">All content</option>
              <option value="hindi">Missing Hindi</option>
              <option value="explanation">Missing explanation</option>
            </select>
          </div>
        </div>
        {loading && !data ? (
          <CardSkeleton lines={8} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : (
          <DataTable
            rows={rows}
            hidePagination
            rowKey={(r) => r.id}
            empty={<EmptyState icon={<FileQuestion className="h-5 w-5" />} title="No questions match" description="Adjust the filters or add a new question." />}
            columns={[
              {
                key: "q",
                header: "Question",
                className: "max-w-[420px]",
                cell: (r) => (
                  <div>
                    <p className="line-clamp-2 font-medium text-navy-900">{r.text}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-navy-500">
                      <span>
                        {r.scope} · {r.subject} · {r.topic}
                      </span>
                      {r.source && r.source !== "practice" && (
                        <span className="rounded bg-accent-50 px-1.5 font-semibold uppercase text-royal-700">
                          {r.source}
                        </span>
                      )}
                      {r.imageUrl && (
                        <span className="inline-flex items-center gap-0.5 text-navy-600">
                          <ImageIcon className="h-3 w-3" /> image
                        </span>
                      )}
                      {Object.values(r.optionImages ?? {}).some(Boolean) && (
                        <span className="inline-flex items-center gap-0.5 text-navy-600">
                          <ImageIcon className="h-3 w-3" /> image options
                        </span>
                      )}
                      {!!r.openReports && (
                        <span className="inline-flex items-center gap-0.5 font-semibold text-danger-600">
                          <Flag className="h-3 w-3" /> {r.openReports} report{r.openReports === 1 ? "" : "s"}
                        </span>
                      )}
                    </p>
                  </div>
                ),
              },
              { key: "d", header: "Difficulty", cell: (r) => <DifficultyBadge difficulty={r.difficulty} /> },
              { key: "a", header: "Attempts", align: "right", cell: (r) => r.stats.attempts.toLocaleString("en-IN") },
              { key: "c", header: "Correct rate", align: "right", cell: (r) => (r.stats.attempts ? `${Math.round(r.stats.correctRate * 100)}%` : "—") },

              {
                key: "s",
                header: "Status",
                cell: (r) => {
                  const active = r.status === "active";
                  const label = active ? "Active" : r.status === "draft" ? "Draft" : "Inactive";
                  return (
                    <StatusToggleButton
                      active={active}
                      busy={togglingId === r.id}
                      label={label}
                      tone={active ? "success" : r.status === "draft" ? "neutral" : "danger"}
                      onToggle={() => void toggleQuestionStatus(r)}
                    />
                  );
                },
              },
              {
                key: "x",
                header: "",
                align: "right",
                cell: (r) => (
                  <div className="flex justify-end gap-1">
                    <button onClick={() => setEditing(r)} className="rounded-lg p-2 text-navy-500 hover:bg-navy-100 hover:text-navy-900" aria-label="Edit question">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button onClick={() => setDeleting(r)} className="rounded-lg p-2 text-navy-500 hover:bg-danger-50 hover:text-danger-600" aria-label="Delete question">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ),
              },
            ]}
          />
        )}
        <PaginationBar
          page={page}
          pageSize={perPage}
          total={total}
          onPageChange={setPage}
          onPageSizeChange={(n) => setPerPage(n)}
          pageSizeOptions={[25, 50, 100]}
          loading={loading}
        />
      </Card>

      <Modal open={!!editing} onClose={() => !busy && setEditing(null)} locked={busy} title={editing === "new" ? "Add question" : "Edit question"} size="lg">
        {editing && catalog.data && (
          <QuestionForm
            key={editing === "new" ? "new" : `${editing.id}-${editing.updatedAt}`}
            initial={editing === "new" ? undefined : editing}
            catalog={catalog.data}
            onSubmit={(input, media) => void save(input, media)}
            onCancel={() => setEditing(null)}
            saving={busy}
          />
        )}
        {editing && !catalog.data && (catalog.error ? <ErrorState message={catalog.error.message} onRetry={catalog.reload} /> : <CardSkeleton lines={6} className="border-0 p-0 shadow-none" />)}
      </Modal>

      <Modal
        open={!!deleting}
        onClose={() => !busy && setDeleting(null)}
        title="Delete this question?"
        description="It will be removed from future tests. Past attempts keep their copy for result history."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove} loading={busy}>
              Delete
            </Button>
          </>
        }
      />
    </RequirePermission>
  );
}
