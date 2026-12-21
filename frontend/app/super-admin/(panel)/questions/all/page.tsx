"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, FileQuestion, Flag, ImageIcon, ListChecks, Pencil, SlidersHorizontal, Trash2 } from "lucide-react";
import { formatKeys, optionKeysOf } from "@/utils/answerKeys";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/contexts/AuthContext";
import { can } from "@/utils/rbac";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { useSite } from "@/contexts/SiteContext";
import type { AdminQuestion } from "@/types/admin";
import type { ReviewedQuestion } from "@/types/result";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable } from "@/components/admin/DataTable";
import { SelectMenu } from "@/components/common/SelectMenu";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { StatusToggleButton } from "@/components/admin/StatusToggleButton";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { QuestionBankActions } from "@/components/admin/QuestionBankActions";
import { ReviewQuestion } from "@/components/results/ReviewQuestion";
import { PaginationBar } from "@/components/common/Pagination";
import { Card } from "@/components/common/Card";
import { Button, ButtonLink } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { Badge, DifficultyBadge } from "@/components/common/Badge";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { DEMO_MODE } from "@/utils/config";

const PER_PAGE = 25;

function toPreviewQuestion(r: AdminQuestion): ReviewedQuestion {
  return {
    id: r.id,
    number: 1,
    text: r.text,
    textHtml: r.textHtml ?? null,
    textHi: r.textHi ?? null,
    imageUrl: r.imageUrl ?? null,
    options: optionKeysOf(r.options).map((k) => ({
      key: k,
      text: r.options?.[k] ?? "",
      html: r.optionsHtml?.[k] ?? null,
      textHi: r.optionsHi?.[k] ?? null,
      imageUrl: r.optionImages?.[k] ?? null,
    })),
    marks: r.marks,
    topic: r.topic,
    difficulty: r.difficulty,
    type: r.type,
    multiple: r.multiple,
    selected: r.correctOption,
    correctOption: r.correctOption,
    explanation: r.explanation,
    explanationHtml: r.explanationHtml ?? null,
    explanationHi: r.explanationHi ?? null,
    timeSpent: 0,
  };
}

export default function AdminQuestionsPage() {
  const toast = useToast();
  const router = useRouter();
  const { href } = useSite();
  const newUrl = href("/questions/new");
  const editUrl = (id: string) => href(`/questions/${id}/edit`);
  const catalog = useAsync(() => adminService.catalog(), []);
  const { user } = useAuth();

  const [q] = usePageSearch("Search question text");
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("all");
  const [difficulty, setDifficulty] = useState("all");
  const [status, setStatus] = useState("all");
  const [missing, setMissing] = useState<"all" | "hindi" | "explanation">("all");
  const [qType, setQType] = useState("all");
  // Phones only: the four extra filters fold behind a "Filters" button; the badge counts the ones in use.
  const [showFilters, setShowFilters] = useState(false);
  const activeFilters = [difficulty, status, missing, qType].filter((v) => v !== "all").length;
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(PER_PAGE);
  const [deleting, setDeleting] = useState<AdminQuestion | null>(null);
  const [previewing, setPreviewing] = useState<AdminQuestion | null>(null);
  const [busy, setBusy] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Typing waits 350 ms before searching; any filter change goes back to page 1.
  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPage(1), [search, subject, difficulty, status, missing, qType, perPage]);

  /** One page from the server: search and filters run in the database (indexed), not in the browser. */
  const list = useAsync(async () => {
    if (DEMO_MODE) {
      const all = (await adminService.questions()).filter(
        (x) =>
          (!search || x.text.toLowerCase().includes(search.toLowerCase())) &&
          (subject === "all" || x.subjectId === subject) &&
          (difficulty === "all" || x.difficulty === difficulty) &&
          (status === "all" || x.status === status) &&
          (missing === "all" || (missing === "hindi" ? !x.textHi : !x.explanation)) &&
          (qType === "all" || (x.type ?? "single_correct") === qType),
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
      type: qType === "all" ? undefined : qType,
    });
  }, [page, perPage, search, subject, difficulty, status, missing, qType]);
  const { loading, error, reload } = list;
  const data = list.data?.data ?? null;
  const total = list.data?.meta.total ?? 0;
  const setData = (fn: (prev: AdminQuestion[] | null) => AdminQuestion[]) =>
    list.setData((prev) => (prev ? { ...prev, data: fn(prev.data) } : { data: fn(null), meta: { page: 1, perPage: PER_PAGE, total: 1 } }));

  // Older links: ?add=1 and ?edit=<id> open the full-page editor.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("add") === "1") router.replace(newUrl);
    else if (params.get("edit")) router.replace(editUrl(params.get("edit")!));
    // ?status=rejected (from the Question bank's "not published" notice) opens the list filtered.
    const s = params.get("status");
    if (s && ["active", "review", "rejected", "draft", "retired", "reported"].includes(s)) setStatus(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once on open
  }, []);

  const subjects = useMemo(
    () => [...(catalog.data?.subjects ?? [])].sort((a, b) => `${a.ownerName ?? ""} ${a.name}`.localeCompare(`${b.ownerName ?? ""} ${b.name}`, undefined, { numeric: true })),
    [catalog.data],
  );
  const rows = data ?? [];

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

  /** Active → Inactive; Inactive (published, unchanged) → Active; a draft or an edited question → sent for review. */
  const nextStatus = (r: AdminQuestion): AdminQuestion["status"] => (r.status === "active" ? "retired" : r.status === "retired" && r.review && !r.review.needed ? "active" : "review");
  const toggleQuestionStatus = async (r: AdminQuestion) => {
    if (togglingId === r.id) return;
    const next = nextStatus(r);
    setTogglingId(r.id);
    try {
      const res = await adminService.setQuestionStatus(r.id, next);
      setData((prev) => (prev ?? []).map((x) => (x.id === r.id ? { ...x, status: res.status } : x)));
      toast.success(res.status === "active" ? "Question marked Active" : res.status === "review" ? "Sent for review" : "Question marked Inactive", res.status === "review" ? "It goes live once a reviewer publishes it." : undefined);
    } catch (e) {
      toast.error("Couldn't update status", e instanceof Error ? e.message : undefined);
    } finally {
      setTogglingId(null);
    }
  };

  const actionButtons = (r: AdminQuestion) => (
    <div className="flex shrink-0 items-center justify-end gap-0.5">
      <button
        type="button"
        onClick={() => setPreviewing(r)}
        className="rounded-lg p-1.5 text-navy-500 hover:bg-royal-50 hover:text-royal-700"
        title="Preview question"
        aria-label="Preview question"
      >
        <Eye className="h-4 w-4" />
      </button>
      {can(user, "questions.update") && (
        <Link href={editUrl(r.id)} className="rounded-lg p-1.5 text-navy-500 hover:bg-navy-100 hover:text-navy-900" title="Edit question" aria-label="Edit question">
          <Pencil className="h-4 w-4" />
        </Link>
      )}
      {can(user, "questions.delete") && (
        <button onClick={() => setDeleting(r)} className="rounded-lg p-1.5 text-navy-500 hover:bg-danger-50 hover:text-danger-600" title="Delete question" aria-label="Delete question">
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  return (
    <RequirePermission perm="questions">
      <Link href="/dashboard/questions" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-500 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <PageHeader
        title="Manage questions"
        description="Search, add, edit or retire questions."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <QuestionBankActions />
          </div>
        }
      />
      <Card>
        {/* One even row on wide screens (search and subject wider); search and subject full width above the
            other filters on tablets. Phones: two lines — search, then subject + a "Filters" button that
            opens the other four filters (two per row). */}
        <div className="grid grid-cols-2 gap-2 border-b border-navy-100 p-3 sm:grid-cols-4 sm:gap-2.5 sm:p-4 xl:grid-cols-[minmax(0,1.5fr)_repeat(4,minmax(0,1fr))]">
          <SelectMenu
            size="sm"
            value={subject}
            onChange={setSubject}
            ariaLabel="Subject"
            className="w-full sm:col-span-4 xl:col-span-1"
            options={[
              { value: "all", label: "All subjects" },
              ...subjects.map((s) => ({ value: String(s.id), label: `${s.ownerName ? `${s.ownerName} · ` : ""}${s.name}` })),
            ]}
          />
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-controls="question-filters"
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border text-[13px] font-semibold transition sm:hidden ${showFilters || activeFilters ? "border-royal-300 bg-royal-50 text-royal-700" : "border-navy-200 bg-white text-navy-700"}`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filters
            {activeFilters > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-royal-600 px-1 text-[11px] text-white">{activeFilters}</span>}
          </button>
          <div id="question-filters" className={`${showFilters ? "col-span-2 grid grid-cols-2 gap-2" : "hidden"} sm:contents`}>
            <SelectMenu
              size="sm"
              value={difficulty}
              onChange={setDifficulty}
              ariaLabel="Difficulty"
              className="w-full"
              options={[
                { value: "all", label: "All levels" },
                { value: "easy", label: "Easy" },
                { value: "medium", label: "Medium" },
                { value: "hard", label: "Hard" },
              ]}
            />
            <SelectMenu
              size="sm"
              align="right"
              value={status}
              onChange={setStatus}
              ariaLabel="Status"
              className="w-full"
              options={[
                { value: "all", label: "Any status" },
                { value: "active", label: "Active" },
                { value: "review", label: "In review" },
                { value: "rejected", label: "Sent back" },
                { value: "draft", label: "Draft" },
                { value: "retired", label: "Inactive" },
                { value: "reported", label: "Reported by students" },
              ]}
            />
            <SelectMenu
              size="sm"
              value={missing}
              onChange={(v) => setMissing(v as typeof missing)}
              ariaLabel="Content check"
              className="w-full"
              options={[
                { value: "all", label: "All content" },
                { value: "hindi", label: "Missing Hindi" },
                { value: "explanation", label: "Missing explanation" },
              ]}
            />
            <SelectMenu
              size="sm"
              align="right"
              value={qType}
              onChange={setQType}
              ariaLabel="Question type"
              className="w-full"
              options={[
                { value: "all", label: "All types" },
                { value: "single_correct", label: "Single correct" },
                { value: "multiple_correct", label: "Multiple correct" },
              ]}
            />
          </div>
        </div>
        {loading && !data ? (
          <CardSkeleton label="Loading questions…" lines={8} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : (
          <DataTable
            dense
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
                    <p className="line-clamp-2 text-[13.5px] font-medium leading-snug text-navy-900 sm:text-sm">{r.text}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-navy-500">
                      <span>
                        {r.scope} · {r.subject} · {r.topic}
                      </span>
                      {r.source && r.source !== "practice" && (
                        <span className="rounded bg-accent-50 px-1.5 font-semibold uppercase text-royal-700">
                          {r.source}{r.source === "pyq" && r.year ? ` ${r.year}` : ""}
                        </span>
                      )}
                      {r.multiple && (
                        <span className="inline-flex items-center gap-0.5 rounded bg-primary-50 px-1.5 font-semibold text-primary-800" title={`Multiple correct: ${formatKeys(r.correctOption)}`}>
                          <ListChecks className="h-3 w-3" /> multiple correct
                        </span>
                      )}
                      {(r.imageUrl || r.textHtml?.includes("<img")) && (
                        <span className="inline-flex items-center gap-0.5 text-navy-600">
                          <ImageIcon className="h-3 w-3" /> image
                        </span>
                      )}
                      {(Object.values(r.optionImages ?? {}).some(Boolean) || Object.values(r.optionsHtml ?? {}).some((h) => h?.includes("<img"))) && (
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
                    {/* Phones: difficulty, stats and row actions on one compact row instead of 4 stacked lines. */}
                    <div className="mt-1.5 flex items-center justify-between gap-2 lg:hidden">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-navy-500">
                        <DifficultyBadge difficulty={r.difficulty} />
                        <span>{r.stats.attempts.toLocaleString("en-IN")} att</span>
                        {r.stats.attempts > 0 && <span>· {Math.round(r.stats.correctRate * 100)}%</span>}
                      </div>
                      {actionButtons(r)}
                    </div>
                  </div>
                ),
              },
              { key: "d", header: "Difficulty", mobile: "hide", cell: (r) => <DifficultyBadge difficulty={r.difficulty} /> },
              { key: "a", header: "Attempts", align: "right", mobile: "hide", cell: (r) => r.stats.attempts.toLocaleString("en-IN") },
              { key: "c", header: "Correct rate", align: "right", mobile: "hide", cell: (r) => (r.stats.attempts ? `${Math.round(r.stats.correctRate * 100)}%` : "—") },

              {
                key: "s",
                header: "Status",
                cell: (r) => {
                  if (r.status === "review") {
                    return (
                      <span title="Waiting for a reviewer to publish it">
                        <Badge tone="warning">In review</Badge>
                      </span>
                    );
                  }
                  if (r.status === "rejected") {
                    return (
                      <div className="max-w-[220px]">
                        <Badge tone="danger">Sent back</Badge>
                        {r.review?.note && <p className="mt-1 line-clamp-2 text-xs text-danger-700" title={r.review.note}>{r.review.note}</p>}
                        <Link href={editUrl(r.id)} className="mt-0.5 inline-block text-xs font-semibold text-royal-700 hover:underline">
                          Fix &amp; resend →
                        </Link>
                      </div>
                    );
                  }
                  const active = r.status === "active";
                  const next = nextStatus(r);
                  const label = active ? "Active" : r.status === "draft" ? "Draft" : "Inactive";
                  return (
                    <StatusToggleButton
                      active={active}
                      busy={togglingId === r.id}
                      label={label}
                      tone={active ? "success" : r.status === "draft" ? "neutral" : "danger"}
                      title={next === "review" ? "Click to send it for review" : undefined}
                      ariaLabel={next === "review" ? "Send for review" : undefined}
                      onToggle={() => void toggleQuestionStatus(r)}
                    />
                  );
                },
              },
              {
                key: "x",
                header: "Actions",
                align: "right",
                mobile: "hide",
                cell: actionButtons,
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

      <Modal
        open={!!previewing}
        onClose={() => setPreviewing(null)}
        title="Question Preview"
        description={previewing ? `${previewing.scope} · ${previewing.subject} · ${previewing.topic}` : undefined}
        size="lg"
        footer={
          previewing && (
            <>
              <Button variant="outline" onClick={() => setPreviewing(null)}>
                Close
              </Button>
              {can(user, "questions.update") && (
                <ButtonLink href={editUrl(previewing.id)} leftIcon={<Pencil className="h-4 w-4" />}>
                  Edit question
                </ButtonLink>
              )}
            </>
          )
        }
      >
        {previewing && <ReviewQuestion q={toPreviewQuestion(previewing)} preview />}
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
