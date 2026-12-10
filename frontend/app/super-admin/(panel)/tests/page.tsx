"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Crown, FileText, Plus, Search, Sparkles } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { managedTestService } from "@/services/managedTest.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { selectSm } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { StatStrip, StatStripItem } from "@/components/dashboard/StatStrip";
import { Card } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { useAuth } from "@/contexts/AuthContext";
import { can } from "@/utils/rbac";
import { Badge, DifficultyBadge } from "@/components/common/Badge";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";

const NEW_TEST = "/super-admin/tests/new";

const STATUS_BADGE = {
  published: { tone: "success" as const, label: "Published" },
  draft: { tone: "warning" as const, label: "Draft" },
  unpublished: { tone: "neutral" as const, label: "Unpublished" },
};

export default function AdminManagedTestsPage() {
  const router = useRouter();

  const [search, setSearch] = useState("");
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
        description="Create centralized Free & Paid Plan tests from the Question Bank, manage publication and monitor participation."
        action={
          mayAdd && (
            <ButtonLink href={NEW_TEST} leftIcon={<Plus className="h-4 w-4" />}>
              Create New Test
            </ButtonLink>
          )
        }
      />

      {/* KPI overview strip */}
      <StatStrip className="mb-6 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        <StatStripItem label="Total Tests" value={counts.total} />
        <StatStripItem label="Live Tests" value={counts.published} valueClassName="text-success-600" />
        <StatStripItem label="Free Tests" value={counts.free} />
        <StatStripItem label="Paid Plan Tests" value={counts.paid} valueClassName="text-royal-700" />
        <StatStripItem label="Valid Submissions" value={counts.submissions} />
      </StatStrip>

      <Card className="overflow-hidden">
        {/* Filters: two rows of two on phones (search + status, access + difficulty), one row on desktop. */}
        <div className="grid grid-cols-2 gap-2 border-b border-navy-100 bg-surface/70 p-3 sm:gap-2.5 sm:p-4 lg:grid-cols-12">
          <div className="relative min-w-0 lg:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400 sm:left-3.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tests…"
              aria-label="Search tests by title or instructions"
              className="h-10 w-full rounded-xl border border-navy-200 bg-white pl-9 pr-2 text-sm sm:pl-10 sm:pr-3 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${selectSm} w-full lg:col-span-2`} aria-label="Status">
            <option value="all">All statuses</option>
            <option value="published">Published</option>
            <option value="draft">Drafts</option>
            <option value="unpublished">Unpublished</option>
          </select>
          <select value={accessFilter} onChange={(e) => setAccessFilter(e.target.value)} className={`${selectSm} w-full lg:col-span-2`} aria-label="Access">
            <option value="all">Free & Paid</option>
            <option value="free">Free Tests only</option>
            <option value="paid">Paid Plan Tests only</option>
          </select>
          <select value={levelFilter} onChange={(e) => setLevelFilter(e.target.value)} className={`${selectSm} w-full lg:col-span-2`} aria-label="Difficulty">
            <option value="all">All levels</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </div>

        {tests.loading && !tests.data ? (
          <CardSkeleton lines={6} className="border-0 shadow-none" />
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
                  const open = `/super-admin/tests/${t.id}`;
                  return (
                    <tr key={t.id} onClick={() => router.push(open)} className="group cursor-pointer transition hover:bg-surface/70">
                      <td className="max-w-[360px] px-4 py-2.5">
                        <Link href={open} onClick={(e) => e.stopPropagation()} className="block truncate font-semibold text-navy-900 group-hover:text-royal-700">
                          {t.title}
                        </Link>
                        <p className="truncate text-xs text-navy-400">{t.courseName}</p>
                      </td>
                      <td className="px-4 py-2.5">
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
                      <td className="px-4 py-2.5">
                        <DifficultyBadge difficulty={t.level} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-xs text-navy-600">
                        {t.totalQuestions} Q · {t.durationMinutes} min
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-navy-800">{t.submittedCount}</td>
                      <td className="px-4 py-2.5">
                        <Badge tone={st.tone}>{st.label}</Badge>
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
