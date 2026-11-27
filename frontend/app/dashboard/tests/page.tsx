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
import { RecentResults } from "@/components/dashboard/RecentResults";
import { cn } from "@/utils/cn";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "class", label: "Classes" },
  { key: "entrance", label: "Entrance Exams" },
] as const;

export default function MyTestsPage() {
  const { href } = useSite();
  const { data, loading, error, reload } = useAsync(() => testService.list(), []);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const [q, setQ] = useState("");

  const items = useMemo(
    () => (data ?? []).filter((t) => (filter === "all" || t.category === filter) && t.title.toLowerCase().includes(q.trim().toLowerCase())),
    [data, filter, q],
  );

  return (
    <>
      <PageHeader title="My Tests" description="Every test you’ve taken, newest first." action={<ButtonLink href={href("/test/start")} variant="accent">Start a test</ButtonLink>} />
      <Card className="p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="tablist" className="inline-flex rounded-xl bg-navy-50 p-1">
            {FILTERS.map((f) => (
              <button key={f.key} role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)} className={cn("rounded-lg px-3.5 py-1.5 text-sm font-medium transition", filter === f.key ? "bg-white text-navy-900 shadow-card" : "text-navy-500 hover:text-navy-800")}>
                {f.label}
              </button>
            ))}
          </div>
          <label className="relative block sm:w-64">
            <span className="sr-only">Search tests</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by subject or topic" className="h-10 w-full rounded-xl border border-navy-200 bg-white pl-9 pr-3 text-sm focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100" />
          </label>
        </div>
        <div className="mt-4">
          {loading ? (
            <CardSkeleton lines={5} className="border-0 shadow-none" />
          ) : error ? (
            <ErrorState message={error.message} onRetry={reload} />
          ) : items.length ? (
            <RecentResults items={items} />
          ) : data?.length ? (
            <EmptyState icon={<Search className="h-5 w-5" />} title="No tests match" description="Try a different filter or search term." />
          ) : (
            <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No tests yet" description="Your completed tests will appear here." action={<ButtonLink href={href("/test/start")} variant="accent">Start your free trial</ButtonLink>} />
          )}
        </div>
      </Card>
    </>
  );
}
