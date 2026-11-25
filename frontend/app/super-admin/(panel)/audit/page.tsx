"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminGapsService, type AuditEntry } from "@/services/gaps.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { SearchInput } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Button } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

/** "plans.update" → "Plans · update" */
const readable = (a: AuditEntry) => {
  const [entity, verb] = a.action.split(".");
  return `${(entity ?? "").replace(/-/g, " ").replace(/^\w/, (c) => c.toUpperCase())} · ${(verb ?? "").replace(/_/g, " ")}`;
};

/** Every change admins made: who, what, which record, the data sent and whether it worked. */
export default function AuditPage() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const { data, loading, error, reload } = useAsync(() => adminGapsService.auditLogs({ page, q: search || undefined }), [page, search]);
  const items = data?.data ?? [];
  const pages = Math.max(1, Math.ceil((data?.meta.total ?? 0) / 50));

  return (
    <RequirePermission perm="audit.view">
      <PageHeader title="Audit log" description="Every change made in the admin panel: prices, packages, refunds, questions, notes, settings. Passwords and codes are never stored." />
      <Card>
        <div className="border-b border-navy-100 p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Search action, admin or path" />
        </div>
        {loading && !data ? (
          <CardSkeleton lines={8} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : !items.length ? (
          <EmptyState icon={<History className="h-5 w-5" />} title="No changes recorded yet" description="Changes made in the admin panel appear here." className="m-4" />
        ) : (
          <ul className="divide-y divide-navy-100">
            {items.map((a) => (
              <li key={a.id} className="px-4 py-3">
                <button className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left" onClick={() => setOpen(open === a.id ? null : a.id)}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-navy-900">
                      {readable(a)}
                      {a.entityId && <span className="ml-1 font-normal text-navy-500">#{a.entityId}</span>}
                    </span>
                    <span className="block text-xs text-navy-500">
                      {a.userName ?? "Admin"} · {when(a.at)} · {a.ip}
                    </span>
                  </span>
                  <Badge tone={a.status < 300 ? "success" : a.status < 500 ? "warning" : "danger"}>{a.status < 300 ? "Done" : `Failed (${a.status})`}</Badge>
                </button>
                {open === a.id && (
                  <pre translate="no" className="mt-2 max-h-64 overflow-auto rounded-xl bg-surface p-3 text-xs text-navy-700">
                    {a.method} {a.path}
                    {"\n"}
                    {a.changes ? JSON.stringify(a.changes, null, 2) : "(no data sent)"}
                  </pre>
                )}
              </li>
            ))}
          </ul>
        )}
        {(data?.meta.total ?? 0) > 50 && (
          <div className="flex items-center justify-between border-t border-navy-100 px-4 py-3 text-sm text-navy-500">
            <span>
              Page {page} / {pages}
            </span>
            <span className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
                Newer
              </Button>
              <Button size="sm" variant="outline" disabled={page >= pages || loading} onClick={() => setPage((p) => p + 1)}>
                Older
              </Button>
            </span>
          </div>
        )}
      </Card>
    </RequirePermission>
  );
}
