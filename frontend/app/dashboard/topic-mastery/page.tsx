"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, BarChart3, Search } from "lucide-react";
import { useSite } from "@/contexts/SiteContext";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { useAsync } from "@/hooks/useAsync";
import { insightsService } from "@/services/insights.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { SelectMenu } from "@/components/common/SelectMenu";
import { MasteryList } from "@/components/dashboard/MasteryList";

/** /dashboard/topic-mastery — searchable, paginated list of the student's performance in every topic. */
export default function TopicMasteryPage() {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => insightsService.skill(), []);
  const [q] = usePageSearch("Search topic or subject");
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
  const { setPage } = pager;
  useEffect(() => setPage(1), [q, setPage]);

  return (
    <div className="space-y-4">
      <Link href={href("/dashboard")} className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-500 transition-colors hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" />
        Back
      </Link>

      <PageHeader
        title="Topic mastery"
        description={
          allTopics.length
            ? `${allTopics.length} ${allTopics.length === 1 ? "topic" : "topics"} practised.`
            : "Your level in every topic."
        }
        action={
          subjects.length > 1 ? (
            <SelectMenu
              size="sm"
              align="right"
              value={subject}
              onChange={(v) => {
                setSubject(v);
                pager.setPage(1);
              }}
              ariaLabel="Filter by subject"
              className="w-44"
              options={[
                { value: "all", label: "All subjects" },
                ...subjects.map((s) => ({ value: s, label: s })),
              ]}
            />
          ) : undefined
        }
      />

      {loading ? (
        <Card className="p-4">
          <CardSkeleton lines={6} className="border-0 shadow-none" />
        </Card>
      ) : error ? (
        <Card className="p-4">
          <ErrorState message={error.message} onRetry={reload} />
        </Card>
      ) : filtered.length ? (
        <>
          <MasteryList topics={pager.items} cards />
          <PaginationBar
            page={pager.page}
            pageSize={pager.pageSize}
            total={pager.total}
            onPageChange={pager.setPage}
            onPageSizeChange={pager.setPageSize}
            pageSizeOptions={[20, 50, 100]}
            className="rounded-xl border border-navy-100 bg-white shadow-card"
          />
        </>
      ) : allTopics.length ? (
        <Card className="p-4">
          <EmptyState icon={<Search className="h-5 w-5" />} title="No topics match" description="Try another filter" />
        </Card>
      ) : (
        <Card className="p-4">
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="No topic mastery yet"
            description="Take a test first"
            action={
              <ButtonLink href={href("/test/start")} variant="accent">
                Start a test
              </ButtonLink>
            }
          />
        </Card>
      )}
    </div>
  );
}
