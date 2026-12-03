"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, BarChart3, Search } from "lucide-react";
import { useSite } from "@/contexts/SiteContext";
import { useAsync } from "@/hooks/useAsync";
import { insightsService } from "@/services/insights.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { MasteryList } from "@/components/dashboard/MasteryList";

/** /dashboard/topic-mastery — searchable, paginated list of the student's performance in every topic. */
export default function TopicMasteryPage() {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => insightsService.skill(), []);
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState("all");

  const allTopics = data?.topics ?? [];

  const subjects = useMemo(
    () => Array.from(new Set(allTopics.map((t) => t.subject).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [allTopics],
  );

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return allTopics.filter((t) => {
      if (subject !== "all" && t.subject !== subject) return false;
      if (!query) return true;
      return t.topic.toLowerCase().includes(query) || t.subject.toLowerCase().includes(query);
    });
  }, [allTopics, q, subject]);

  const pager = usePagination(filtered, 20);

  return (
    <div className="space-y-4">
      <Link href={href("/dashboard")} className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-500 transition-colors hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" />
        Back to dashboard
      </Link>

      <PageHeader
        title="Topic mastery"
        description={
          allTopics.length
            ? `${allTopics.length} ${allTopics.length === 1 ? "topic" : "topics"} practised, weighted by question difficulty.`
            : "Your mastery level in every topic, weighted by question difficulty."
        }
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <label className="relative block w-full sm:w-64">
              <span className="sr-only">Search topic</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
              <input
                type="search"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  pager.setPage(1);
                }}
                placeholder="Search topic or subject"
                className="h-10 w-full rounded-xl border border-navy-200 bg-white pl-9 pr-3 text-sm focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100"
              />
            </label>
            {subjects.length > 1 && (
              <select
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  pager.setPage(1);
                }}
                aria-label="Filter by subject"
                className="h-10 rounded-xl border border-navy-200 bg-white px-3 text-sm font-medium text-navy-700 focus:border-primary-400 focus:outline-none"
              >
                <option value="all">All subjects</option>
                {subjects.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>
        }
      />

      <Card className="p-4 sm:p-6">
        {loading ? (
          <CardSkeleton lines={6} className="border-0 shadow-none" />
        ) : error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : filtered.length ? (
          <>
            <MasteryList topics={pager.items} />
            <PaginationBar
              page={pager.page}
              pageSize={pager.pageSize}
              total={pager.total}
              onPageChange={pager.setPage}
              onPageSizeChange={pager.setPageSize}
              pageSizeOptions={[20, 50, 100]}
              className="-mx-4 -mb-4 mt-4 sm:-mx-6 sm:-mb-6"
            />
          </>
        ) : allTopics.length ? (
          <EmptyState icon={<Search className="h-5 w-5" />} title="No topics match" description="Try a different topic name or subject filter." />
        ) : (
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="No topic mastery yet"
            description="Complete a test to unlock topic-by-topic mastery tracking."
            action={
              <ButtonLink href={href("/test/start")} variant="accent">
                Start a test
              </ButtonLink>
            }
          />
        )}
      </Card>
    </div>
  );
}
