"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, CheckCircle2, ChevronRight, Clock3, Eye, EyeOff, FilePen, Megaphone, Pencil, Plus, Send, Trash2, Undo2 } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminAnnouncementService, type AdminAnnouncement, type AnnouncementPriority, type AnnouncementState } from "@/services/announcement.service";
import { AnnouncementModal, PhotoMark, PriorityBadge, announcementDate } from "@/components/announcements/AnnouncementParts";
import { ANNOUNCEMENT_STATE as STATE, useAnnouncementActions } from "@/components/admin/announcementAdmin";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable } from "@/components/admin/DataTable";
import { SelectMenu } from "@/components/common/SelectMenu";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { StatStrip, StatStripItem } from "@/components/dashboard/StatStrip";
import { Card } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { ButtonLink } from "@/components/common/Button";
import { PaginationBar } from "@/components/common/Pagination";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { useAuth } from "@/contexts/AuthContext";
import { useSite } from "@/contexts/SiteContext";
import { can } from "@/utils/rbac";
import { formatRelative } from "@/utils/format";
import { cn } from "@/utils/cn";

/**
 * Announcements to students (all, School by class, Entrance by exam): publish now or later, take down, delete;
 * with read counts. New / Edit open their own page. On a computer the eye button shows the message in a popup;
 * on a phone each announcement is a compact card that opens its own page.
 */
export default function AdminAnnouncementsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { href } = useSite();
  const { act: runAction, actingId } = useAnnouncementActions();
  const mayAdd = can(user, "announcements.add");
  const mayUpdate = can(user, "announcements.update");
  const mayDelete = can(user, "announcements.delete");

  const [search] = usePageSearch("Search announcements");
  const [q, setQ] = useState("");
  const [state, setState] = useState<"" | AnnouncementState>("");
  const [priority, setPriority] = useState<"" | AnnouncementPriority>("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(15);
  const [viewing, setViewing] = useState<AdminAnnouncement | null>(null);

  // Search on the server, a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, loading, error, reload } = useAsync(
    () => adminAnnouncementService.list({ state: state || undefined, priority: priority || undefined, q: q || undefined, page, perPage }),
    [state, priority, q, page, perPage],
  );
  const stats = data?.stats;

  const act = async (a: AdminAnnouncement, what: "publish" | "unpublish" | "delete") => {
    if (await runAction(a, what)) reload();
  };
  const detail = (a: AdminAnnouncement) => href(`/announcements/${a.id}`);
  // Computer (the table, lg+): the popup. Phone / tablet (the cards): the announcement's own page.
  const openRow = (a: AdminAnnouncement) => (window.matchMedia("(min-width: 1024px)").matches ? setViewing(a) : router.push(detail(a)));

  const filtered = !!(state || priority || q);

  return (
    <RequirePermission perm="announcements">
      <PageHeader
        title="Announcements"
        description="News for students."
        action={
          mayAdd && (
            <ButtonLink href={href("/announcements/new")} size="sm" leftIcon={<Plus className="h-4 w-4" />}>
              New announcement
            </ButtonLink>
          )
        }
      />

      {stats && (
        // Phones: 3 + 3 in two short lines; computers: all 6 in one.
        <StatStrip className="mb-3 grid-cols-3 sm:mb-4 lg:grid-cols-6 max-sm:[&>*]:px-2.5 max-sm:[&>*]:py-2">
          {(
            [
              ["Total", stats.total, <Megaphone key="i" />, "indigo"],
              ["Live", stats.live, <CheckCircle2 key="i" />, "success"],
              ["Scheduled", stats.scheduled, <CalendarClock key="i" />, "info"],
              ["Drafts", stats.draft, <FilePen key="i" />, "slate"],
              ["Expired", stats.expired, <Clock3 key="i" />, "warning"],
              ["Unpublished", stats.unpublished, <EyeOff key="i" />, "danger"],
            ] as const
          ).map(([label, value, icon, tone]) => (
            <StatStripItem key={label} label={label} value={value} icon={icon} tone={tone} valueClassName="mt-1.5 text-xl sm:mt-2.5 sm:text-2xl" />
          ))}
        </StatStrip>
      )}

      <Card>
        <div className="grid grid-cols-2 gap-2 border-b border-navy-100 p-3 sm:flex sm:justify-end sm:p-4">
          <SelectMenu
            size="sm"
            align="right"
            value={state}
            onChange={(v) => {
              setState(v as "" | AnnouncementState);
              setPage(1);
            }}
            ariaLabel="Status"
            className="w-full sm:w-44"
            options={[{ value: "", label: "All statuses" }, ...(Object.keys(STATE) as AnnouncementState[]).map((k) => ({ value: k, label: STATE[k].label }))]}
          />
          <SelectMenu
            size="sm"
            align="right"
            value={priority}
            onChange={(v) => {
              setPriority(v as "" | AnnouncementPriority);
              setPage(1);
            }}
            ariaLabel="Priority"
            className="w-full sm:w-44"
            options={[
              { value: "", label: "All priorities" },
              { value: "normal", label: "Normal" },
              { value: "important", label: "Important" },
              { value: "urgent", label: "Urgent" },
            ]}
          />
        </div>
        {loading && !data ? (
          <CardSkeleton label="Loading announcements…" lines={6} className="border-0 shadow-none" />
        ) : error || !data ? (
          <div className="p-4">
            <ErrorState message={error?.message ?? "Couldn't load the announcements."} onRetry={reload} />
          </div>
        ) : (
          <>
            {/* Phones and tablets: one compact line per announcement; a tap opens its own page. */}
            {data.data.length > 0 && (
              <ul className={cn("divide-y divide-navy-100 lg:hidden", loading && "opacity-60")}>
                {data.data.map((a) => (
                  <li key={a.id}>
                    <Link href={detail(a)} className="flex items-center gap-2.5 px-3 py-2.5 active:bg-primary-50/70 sm:px-4">
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-center gap-1.5">
                          {a.priority !== "normal" && <span className={cn("h-2 w-2 shrink-0 rounded-full", a.priority === "urgent" ? "bg-danger-500" : "bg-warning-500")} aria-label={a.priority} />}
                          <span className="truncate text-sm font-semibold text-navy-900">{a.title}</span>
                          {a.imageUrl && <PhotoMark className="py-0" />}
                        </span>
                        <span className="mt-1 flex min-w-0 items-center gap-1.5 text-[11.5px] text-navy-500">
                          <Badge tone={STATE[a.state].tone} className="shrink-0 px-1.5 py-0 text-[10.5px]">{STATE[a.state].label}</Badge>
                          <span className="truncate">{a.audienceLabel}</span>
                          <span className="shrink-0 text-navy-300">·</span>
                          <span className="shrink-0">{a.updatedAt ? formatRelative(a.updatedAt) : "—"}</span>
                        </span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-navy-300" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <div className={cn(data.data.length > 0 && "max-lg:hidden", loading && "opacity-60")}>
              <DataTable
                rows={data.data}
                rowKey={(a) => a.id}
                hidePagination
                onRowClick={openRow}
                empty={
                  <EmptyState
                    icon={<Megaphone className="h-5 w-5" />}
                    title={filtered ? "Nothing found" : "No announcements yet"}
                    description={filtered ? "Try other filters" : "Write the first one"}
                  />
                }
                columns={[
                  {
                    key: "t",
                    header: "Announcement",
                    mobile: "title",
                    className: "max-w-[380px]",
                    cell: (a) => (
                      <div className="min-w-0">
                        <p className="flex min-w-0 items-center gap-1.5 font-medium text-navy-900">
                          <span className="line-clamp-1 break-words">{a.title}</span>
                          {a.imageUrl && <PhotoMark className="py-0" />}
                        </p>
                        <p className="mt-0.5 line-clamp-1 break-words text-xs text-navy-500">{a.content}</p>
                      </div>
                    ),
                  },
                  {
                    key: "a",
                    header: "Send to",
                    mobile: "pair",
                    cell: (a) => <span className={cn("whitespace-nowrap text-sm", a.audience === "all" ? "text-navy-500" : "font-medium text-navy-800")}>{a.audienceLabel}</span>,
                  },
                  { key: "p", header: "Priority", mobile: "badge", cell: (a) => <PriorityBadge priority={a.priority} /> },
                  {
                    key: "s",
                    header: "Status",
                    mobile: "pair",
                    cell: (a) => (
                      <div>
                        <Badge tone={STATE[a.state].tone}>{STATE[a.state].label}</Badge>
                        {(a.state === "live" || a.state === "scheduled") && a.publishedAt && <p className="mt-1 text-[11px] text-navy-500">{a.state === "scheduled" ? "Goes out " : "Out "}{announcementDate(a.publishedAt)}</p>}
                        {a.expiresAt && a.state !== "draft" && <p className="text-[11px] text-navy-400">{a.state === "expired" ? "Ended " : "Ends "}{announcementDate(a.expiresAt)}</p>}
                      </div>
                    ),
                  },
                  {
                    key: "r",
                    header: "Read by",
                    mobile: "pair",
                    cell: (a) => (
                      <span className="text-sm text-navy-700 tabular-nums">
                        {a.reads}
                        {a.audience === "all" && stats?.students ? <span className="text-navy-400"> / {stats.students}</span> : null}
                      </span>
                    ),
                  },
                  {
                    key: "u",
                    header: "Updated",
                    mobile: "pair",
                    cell: (a) => (
                      <div className="text-xs text-navy-500">
                        <p>{a.updatedAt ? formatRelative(a.updatedAt) : "—"}</p>
                        {(a.updatedBy ?? a.createdBy) && <p className="text-navy-400">by {a.updatedBy ?? a.createdBy}</p>}
                      </div>
                    ),
                  },
                  {
                    key: "x",
                    header: "",
                    align: "right",
                    mobile: "actions",
                    cell: (a) => (
                      <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                        <button onClick={() => setViewing(a)} className="rounded-lg p-2 text-navy-500 hover:bg-primary-50 hover:text-primary-700" aria-label={`View ${a.title}`} title="View">
                          <Eye className="h-4 w-4" />
                        </button>
                        {mayUpdate && (a.state === "draft" || a.state === "unpublished") && (
                          <button disabled={actingId === a.id} onClick={() => void act(a, "publish")} className="rounded-lg p-2 text-navy-500 hover:bg-success-50 hover:text-success-700 disabled:opacity-50" aria-label={`Publish ${a.title}`} title="Publish">
                            <Send className="h-4 w-4" />
                          </button>
                        )}
                        {mayUpdate && (a.state === "live" || a.state === "scheduled") && (
                          <button disabled={actingId === a.id} onClick={() => void act(a, "unpublish")} className="rounded-lg p-2 text-navy-500 hover:bg-warning-50 hover:text-warning-700 disabled:opacity-50" aria-label={`Unpublish ${a.title}`} title="Unpublish">
                            <Undo2 className="h-4 w-4" />
                          </button>
                        )}
                        {mayUpdate && (
                          <Link href={href(`/announcements/${a.id}/edit`)} className="rounded-lg p-2 text-navy-500 hover:bg-navy-100 hover:text-navy-900" aria-label={`Edit ${a.title}`} title="Edit">
                            <Pencil className="h-4 w-4" />
                          </Link>
                        )}
                        {mayDelete && (
                          <button disabled={actingId === a.id} onClick={() => void act(a, "delete")} className="rounded-lg p-2 text-navy-500 hover:bg-danger-50 hover:text-danger-600 disabled:opacity-50" aria-label={`Delete ${a.title}`} title="Delete">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    ),
                  },
                ]}
              />
            </div>
            {data.meta.total > 0 && (
              <PaginationBar
                page={data.meta.page}
                pageSize={perPage}
                total={data.meta.total}
                onPageChange={setPage}
                onPageSizeChange={(n) => {
                  setPerPage(n);
                  setPage(1);
                }}
                pageSizeOptions={[15, 30, 50]}
                loading={loading}
              />
            )}
          </>
        )}
      </Card>

      <AnnouncementModal item={viewing} onClose={() => setViewing(null)} pageHref={viewing ? detail(viewing) : undefined} />
    </RequirePermission>
  );
}
