"use client";

import { useSite } from "@/contexts/SiteContext";
import { useMemo } from "react";
import { ClipboardList, Search } from "lucide-react";
import { usePageSearch } from "@/contexts/PageSearchContext";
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
  const [q] = usePageSearch("Search tests by subject or topic");

  const items = useMemo(() => (data ?? []).filter((t) => t.title.toLowerCase().includes(q.trim().toLowerCase())), [data, q]);
  const pager = usePagination(items, 10);

  return (
    <>
      <PageHeader
        title="My Tests"
        description="Your test history"
        action={
          <ButtonLink size="sm" href={href("/test/start")} variant="accent">
            Start a test
          </ButtonLink>
        }
      />
      {loading ? (
        <CardSkeleton lines={5} />
      ) : error ? (
        <Card className="p-3 sm:p-4">
          <ErrorState message={error.message} onRetry={reload} />
        </Card>
      ) : items.length ? (
        <>
          {/* Each test its own card, a small gap between them. */}
          <RecentResults items={pager.items} cards />
          <Card className="no-hover mt-2 overflow-hidden">
            <PaginationBar
              page={pager.page}
              pageSize={pager.pageSize}
              total={pager.total}
              onPageChange={pager.setPage}
              onPageSizeChange={pager.setPageSize}
              pageSizeOptions={[10, 20, 50]}
              className="border-t-0"
            />
          </Card>
        </>
      ) : (
        <Card className="p-3 sm:p-4">
          {data?.length ? (
            <EmptyState icon={<Search className="h-5 w-5" />} title="No tests match" description="Try another search" />
          ) : (
            <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No tests yet" description="No tests yet" action={<ButtonLink href={href("/test/start")} variant="accent">Start your free trial</ButtonLink>} />
          )}
        </Card>
      )}
    </>
  );
}
