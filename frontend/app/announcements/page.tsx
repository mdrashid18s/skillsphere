"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCheck, Megaphone } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { ANNOUNCEMENTS_READ_EVENT, announcementService } from "@/services/announcement.service";
import { PhotoMark, PriorityBadge, PriorityIcon, announcementDate } from "@/components/announcements/AnnouncementParts";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Button } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PaginationBar } from "@/components/common/Pagination";
import { useToast } from "@/contexts/ToastContext";
import { cn } from "@/utils/cn";

type Filter = "all" | "unread";

const EDGE = { urgent: "border-l-danger-500", important: "border-l-warning-500", normal: "border-l-navy-100" } as const;

/** Announcements from SkillSphere, newest first. Each opens its own page (/announcements/<id>), which marks it read. */
export default function AnnouncementsPage() {
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload, setData } = useAsync(() => announcementService.list({ filter, page, perPage }), [filter, page, perPage]);

  const readAll = async () => {
    setBusy(true);
    try {
      await announcementService.readAll();
      window.dispatchEvent(new Event(ANNOUNCEMENTS_READ_EVENT));
      setData((prev) => {
        const p = prev ?? data ?? { data: [], meta: { page: 1, perPage, total: 0 }, unread: 0 };
        return { ...p, unread: 0, data: p.data.map((x) => ({ ...x, read: true })) };
      });
      toast.success("All marked read");
      if (filter === "unread") reload();
    } catch (e) {
      toast.error("Couldn't mark them read", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const changeFilter = (f: Filter) => {
    setFilter(f);
    setPage(1);
  };

  const unread = data?.unread ?? 0;

  return (
    <>
      <PageHeader
        title="Announcements"
        description="News from SkillSphere"
        action={
          unread > 0 ? (
            <Button size="sm" variant="outline" leftIcon={<CheckCheck className="h-4 w-4" />} loading={busy} onClick={() => void readAll()}>
              Mark all read
            </Button>
          ) : undefined
        }
      />

      <div className="mb-3 flex gap-2" role="tablist" aria-label="Show">
        {(
          [
            ["all", "All"],
            ["unread", unread ? `Unread (${unread})` : "Unread"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            role="tab"
            aria-selected={filter === key}
            onClick={() => changeFilter(key)}
            className={cn("rounded-xl px-3.5 py-2 text-sm font-semibold ring-1 ring-inset transition", filter === key ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-navy-200 hover:ring-navy-400")}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <CardSkeleton label="Loading announcements…" lines={5} />
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load the announcements."} onRetry={reload} />
      ) : !data.data.length ? (
        <EmptyState
          icon={<Megaphone className="h-5 w-5" />}
          title={filter === "unread" ? "All caught up" : "No announcements yet"}
          description={filter === "unread" ? "Nothing unread" : "News appears here"}
        />
      ) : (
        <div className={cn("space-y-2.5 sm:space-y-3", loading && "opacity-60")}>
          {data.data.map((a) => (
            <Link
              key={a.id}
              href={`/announcements/${a.id}`}
              className={cn(
                "flex w-full min-w-0 gap-3 rounded-2xl border border-l-4 border-navy-100 bg-white p-3.5 text-left shadow-card transition hover:border-navy-300 sm:p-4",
                EDGE[a.priority],
                !a.read && "bg-royal-50/40",
              )}
            >
              <PriorityIcon priority={a.priority} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className={cn("min-w-0 break-words font-display text-[15px] leading-snug text-navy-900", !a.read ? "font-bold" : "font-semibold")}>{a.title}</span>
                  {a.priority !== "normal" && <PriorityBadge priority={a.priority} />}
                  {a.imageUrl && <PhotoMark />}
                  {!a.read && <span className="rounded-full bg-accent-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent-700">New</span>}
                </span>
                <span className="mt-1 line-clamp-2 block whitespace-pre-line break-words text-[13px] text-navy-600 sm:text-sm">{a.content}</span>
                <span className="mt-1.5 block text-xs text-navy-400">{announcementDate(a.publishedAt)}</span>
              </span>
            </Link>
          ))}
          <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
            <PaginationBar
              page={data.meta.page}
              pageSize={perPage}
              total={data.meta.total}
              onPageChange={setPage}
              onPageSizeChange={(n) => {
                setPerPage(n);
                setPage(1);
              }}
              pageSizeOptions={[10, 20, 50]}
              loading={loading}
              className="border-t-0"
            />
          </div>
        </div>
      )}
    </>
  );
}
