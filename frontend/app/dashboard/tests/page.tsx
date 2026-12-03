"use client";

import { useSite } from "@/contexts/SiteContext";
import { useMemo, useState } from "react";
import { ClipboardList, Search } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { testService } from "@/services/test.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { ButtonLink } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { RecentResults } from "@/components/dashboard/RecentResults";

/** /dashboard/tests — the tests of the course chosen in My Profile only (the server filters them). */
export default function MyTestsPage() {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => testService.list(), []);
  const [q, setQ] = useState("");

  const items = useMemo(() => (data ?? []).filter((t) => t.title.toLowerCase().includes(q.trim().toLowerCase())), [data, q]);
  const pager = usePagination(items, 10);

  return (
    <>
      <PageHeader
        title="My Tests"
        description="Every test you’ve taken in your course, newest first."
        action={
          // Search sits above the card, next to "Start a test".
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <label className="relative block w-full sm:w-64">
              <span className="sr-only">Search tests</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by subject or topic" className="h-10 w-full rounded-xl border border-navy-200 bg-white pl-9 pr-3 text-sm focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100" />
            </label>
            <ButtonLink href={href("/test/start")} variant="accent">
              Start a test
            </ButtonLink>
          </div>
        }
      />
      <Card className="p-4 sm:p-6">
        <div>
          {loading ? (
            <CardSkeleton lines={5} className="border-0 shadow-none" />
          ) : error ? (
            <ErrorState message={error.message} onRetry={reload} />
          ) : items.length ? (
            <>
              <RecentResults items={pager.items} />
              <PaginationBar
                page={pager.page}
                pageSize={pager.pageSize}
                total={pager.total}
                onPageChange={pager.setPage}
                onPageSizeChange={pager.setPageSize}
                pageSizeOptions={[10, 20, 50]}
                className="-mx-4 -mb-4 mt-4 sm:-mx-6 sm:-mb-6"
              />
            </>
          ) : data?.length ? (
            <EmptyState icon={<Search className="h-5 w-5" />} title="No tests match" description="Try a different search term." />
          ) : (
            <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No tests yet" description="Your completed tests will appear here." action={<ButtonLink href={href("/test/start")} variant="accent">Start your free trial</ButtonLink>} />
          )}
        </div>
      </Card>
    </>
  );
}
