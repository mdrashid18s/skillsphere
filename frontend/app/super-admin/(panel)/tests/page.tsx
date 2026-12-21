"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "@/hooks/useNavRouter";
import { ChevronRight, Crown, FileText, Plus, Sparkles } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { managedTestService, type ManagedTestSummary } from "@/services/managedTest.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { StatusToggleButton } from "@/components/admin/StatusToggleButton";
import { useToast } from "@/contexts/ToastContext";
import { SelectMenu } from "@/components/common/SelectMenu";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { StatStrip, StatStripItem } from "@/components/dashboard/StatStrip";
import { Card } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { useAuth } from "@/contexts/AuthContext";
import { can } from "@/utils/rbac";
import { Badge, DifficultyBadge } from "@/components/common/Badge";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";

const NEW_TEST = "/dashboard/tests/new";

const STATUS_BADGE = {
  published: { tone: "success" as const, label: "Published" },
  draft: { tone: "warning" as const, label: "Draft" },
  unpublished: { tone: "neutral" as const, label: "Unpublished" },
};

export default function AdminManagedTestsPage() {
  const router = useRouter();

  const [search] = usePageSearch("Search tests");
  const [debounced, setDebounced] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [accessFilter, setAccessFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");

  const { user } = useAuth();
  const mayAdd = can(user, "tests.add");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const mayPublish = can(user, "tests.update");
  const toast = useToast();
  const [toggling, setToggling] = useState<string | null>(null);

  const tests = useAsync(
    () =>
      managedTestService.list({
        status: statusFilter,
        access_type: accessFilter,
        level: levelFilter,
        search: debounced || undefined,
      }),
    [statusFilter, accessFilter, levelFilter, debounced],
  );

  // Published ↔ Unpublished from the list (a draft is finished and published on its own page).
  const toggleLive = async (t: ManagedTestSummary) => {
    if (toggling) return;
    setToggling(t.id);
    try {
      const res = t.status === "published" ? await managedTestService.unpublish(t.id) : await managedTestService.publish(t.id);
      tests.setData((prev) => (prev ?? []).map((x) => (x.id === t.id ? { ...x, status: res.test.status } : x)));
      toast.success(res.test.status === "published" ? `${t.title} is live` : `${t.title} unpublished`, res.test.status === "published" ? undefined : "Hidden from students.");
    } catch (e) {
      toast.error("Couldn't update status", e instanceof Error ? e.message : undefined);
    } finally {
      setToggling(null);
    }
  };

  const items = tests.data ?? [];
  const pager = usePagination(items, 20);
  // A new search or filter starts again at page 1.
  const { setPage } = pager;
  useEffect(() => setPage(1), [statusFilter, accessFilter, levelFilter, debounced, setPage]);
  const counts = useMemo(() => {
    return {
      total: items.length,
      published: items.filter((t) => t.status === "published").length,
      free: items.filter((t) => t.accessType === "free").length,
      paid: items.filter((t) => t.accessType === "paid").length,
      submissions: items.reduce((sum, t) => sum + t.submittedCount, 0),
    };
  }, [items]);

  return (
    <RequirePermission perm="tests">
      <PageHeader
        title="Test Management"
        description="Create and publish Free & Plan tests."
        action={
          mayAdd && (
            <ButtonLink size="sm" href={NEW_TEST} leftIcon={<Plus className="h-4 w-4" />}>
              Create New Test
            </ButtonLink>
          )
        }
      />

      {/* KPI overview strip */}
      <StatStrip className="mb-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        <StatStripItem label="Total Tests" value={counts.total} />
        <StatStripItem label="Live Tests" value={counts.published} valueClassName="text-success-600" />
        <StatStripItem label="Free Tests" value={counts.free} />
        <StatStripItem label="Paid Plan Tests" value={counts.paid} valueClassName="text-royal-700" />
        <StatStripItem label="Valid Submissions" value={counts.submissions} />
      </StatStrip>

      <Card className="overflow-hidden">
        {/* Filters */}
        <div className="grid grid-cols-3 gap-2 border-b border-navy-100 bg-surface/70 p-3 sm:flex sm:flex-wrap sm:items-center sm:justify-end sm:gap-2.5 sm:p-3.5">
          <SelectMenu
            size="sm"
            value={statusFilter}
            onChange={setStatusFilter}
            ariaLabel="Status"
            className="w-full sm:w-36"
            options={[
              { value: "all", label: "All statuses" },
              { value: "published", label: "Published" },
              { value: "draft", label: "Drafts" },
              { value: "unpublished", label: "Unpublished" },
            ]}
          />
          <SelectMenu
            size="sm"
            value={accessFilter}
            onChange={setAccessFilter}
            ariaLabel="Access"
            className="w-full sm:w-44"
            options={[
              { value: "all", label: "Free & Paid" },
              { value: "free", label: "Free Tests only" },
              { value: "paid", label: "Paid Plan Tests only" },
            ]}
          />
          <SelectMenu
            size="sm"
            align="right"
            value={levelFilter}
            onChange={setLevelFilter}
            ariaLabel="Difficulty"
            className="w-full sm:w-32"
            options={[
              { value: "all", label: "All levels" },
              { value: "easy", label: "Easy" },
              { value: "medium", label: "Medium" },
              { value: "hard", label: "Hard" },
            ]}
          />
        </div>

        {tests.loading && !tests.data ? (
          <CardSkeleton label="Loading tests…" lines={6} className="border-0 shadow-none" />
        ) : tests.error ? (
          <div className="p-4">
            <ErrorState message={tests.error.message} onRetry={tests.reload} />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="No centralized tests found"
            description="Create a test, pick questions from the Question Bank, and publish it for students."
            action={
              mayAdd && (
                <ButtonLink href={NEW_TEST} leftIcon={<Plus className="h-4 w-4" />}>
                  Create First Test
                </ButtonLink>
              )
            }
            className="m-4"
          />
        ) : (
          // Overview only; a row opens the test page with all its details, edit, publish and results.
          <div className="stack-table overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-navy-100 bg-surface text-left text-[11px] font-semibold uppercase tracking-wider text-navy-500">
                  <th className="px-4 py-2.5">Test</th>
                  <th className="px-4 py-2.5">Access</th>
                  <th className="px-4 py-2.5">Difficulty</th>
                  <th className="px-4 py-2.5">Paper</th>
                  <th className="px-4 py-2.5 text-right">Submitted</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="w-8 px-2 py-2.5" aria-hidden />
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {pager.items.map((t) => {
                  const st = STATUS_BADGE[t.status] ?? STATUS_BADGE.draft;
                  const open = `/dashboard/tests/${t.id}`;
                  return (
                    <tr key={t.id} onClick={() => router.push(open)} className="group cursor-pointer transition hover:bg-surface/70">
                      <td className="max-w-[360px] px-4 py-2.5">
                        <Link href={open} onClick={(e) => e.stopPropagation()} className="block truncate font-semibold text-navy-900 group-hover:text-royal-700">
                          {t.title}
                        </Link>
                        <p className="truncate text-xs text-navy-400">
                          {t.courseName}
                          {/* Phones: a list card is only the name, course, free/paid and status; the rest is on the test page. */}
                          <span className="md:hidden">{t.accessType === "free" ? " · Free" : " · Paid"}</span>
                        </p>
                      </td>
                      <td data-stack="hide" className="px-4 py-2.5">
                        {t.accessType === "free" ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-success-700">
                            <Sparkles className="h-3 w-3" /> Free
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-royal-700">
                            <Crown className="h-3 w-3" /> Paid
                          </span>
                        )}
                      </td>
                      <td data-stack="hide" className="px-4 py-2.5">
                        <DifficultyBadge difficulty={t.level} />
                      </td>
                      <td data-stack="hide" className="whitespace-nowrap px-4 py-2.5 text-xs text-navy-600">
                        {t.totalQuestions} Q · {t.durationMinutes} min
                      </td>
                      <td data-stack="hide" className="px-4 py-2.5 text-right font-semibold tabular-nums text-navy-800">{t.submittedCount}</td>
                      <td className="px-4 py-2.5">
                        {mayPublish && t.status !== "draft" ? (
                          <span onClick={(e) => e.stopPropagation()}>
                            <StatusToggleButton
                              active={t.status === "published"}
                              busy={toggling === t.id}
                              label={st.label}
                              tone={t.status === "published" ? "success" : "danger"}
                              title={t.status === "published" ? "Click to unpublish" : "Click to publish"}
                              ariaLabel={t.status === "published" ? `Unpublish ${t.title}` : `Publish ${t.title}`}
                              onToggle={() => void toggleLive(t)}
                            />
                          </span>
                        ) : (
                          <Badge tone={st.tone}>{st.label}</Badge>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-navy-300 group-hover:text-royal-600">
                        <ChevronRight className="h-4 w-4" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {items.length > 0 && (
          <PaginationBar
            page={pager.page}
            pageSize={pager.pageSize}
            total={pager.total}
            onPageChange={pager.setPage}
            onPageSizeChange={pager.setPageSize}
            pageSizeOptions={[20, 50, 100]}
          />
        )}
      </Card>
    </RequirePermission>
  );
}
