"use client";

import { scoreColor } from "@/utils/scoreColor";
import { useMemo, useState } from "react";
import { Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable, SearchInput, selectSm } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Avatar } from "@/components/common/Avatar";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { formatDate, formatRelative } from "@/utils/format";
import { StudentActions } from "@/components/admin/StudentActions";
import { Button } from "@/components/common/Button";
import { useToast } from "@/contexts/ToastContext";
import { adminReportsService } from "@/services/extras.service";
import { Download } from "lucide-react";

/** All students as a CSV file that opens in Excel. */
function ExportStudentsButton() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="outline"
      loading={busy}
      leftIcon={<Download className="h-4 w-4" />}
      onClick={async () => {
        setBusy(true);
        try {
          await adminReportsService.exportStudents();
        } catch (e) {
          toast.error("Couldn't download", e instanceof Error ? e.message : undefined);
        } finally {
          setBusy(false);
        }
      }}
    >
      Download Excel (CSV)
    </Button>
  );
}

export default function AdminStudentsPage() {
  const { data, loading, error, reload } = useAsync(() => adminService.students(), []);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const rows = useMemo(
    () =>
      (data ?? []).filter((s) => {
        const t = q.trim().toLowerCase();
        return (!t || s.name.toLowerCase().includes(t) || s.email.toLowerCase().includes(t)) && (status === "all" || (status === "unverified" ? !s.verified : s.status === status));
      }),
    [data, q, status],
  );

  return (
    <RequirePermission perm="students.manage">
      <PageHeader eyebrow="Students" title="Students" description="Everyone registered on SkillSphere: their tests, free tests left and plan." action={<ExportStudentsButton />} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput value={q} onChange={setQ} placeholder="Search name or email" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectSm} aria-label="Filter by status">
            <option value="all">All students</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="unverified">Unverified email</option>
          </select>
        </div>
        {loading ? (
          <CardSkeleton lines={6} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            empty={<EmptyState icon={<Users className="h-5 w-5" />} title="No students found" description="Try a different search or filter." />}
            columns={[
              {
                key: "name",
                header: "Student",
                cell: (r) => (
                  <div className="flex items-center gap-3">
                    <Avatar name={r.name} size="sm" />
                    <div>
                      <p className="font-medium text-navy-900">{r.name}</p>
                      <p className="text-xs text-navy-500">{r.email}</p>
                    </div>
                  </div>
                ),
              },
              { key: "mobile", header: "Mobile", cell: (r) => r.mobile },
              { key: "verified", header: "Email", cell: (r) => (r.verified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Unverified</Badge>) },
              { key: "tests", header: "Tests", align: "right", cell: (r) => r.testsTaken },
              {
                key: "plan",
                header: "Plans",
                cell: (r) => (
                  <div className="flex max-w-[260px] flex-wrap gap-1">
                    {(r.plans ?? []).map((p) => (
                      <Badge key={p.planName} tone="accent">
                        {p.planName} · {p.testsLeft === null ? "unlimited" : `${p.testsLeft} tests left`}
                      </Badge>
                    ))}
                    {(r.pendingPlans ?? []).map((p) => (
                      <Badge key={p} tone="warning">
                        {p} requested
                      </Badge>
                    ))}
                    {!r.plans?.length && !r.pendingPlans?.length && <span className="text-xs text-navy-400">No plan</span>}
                  </div>
                ),
              },
              {
                key: "free",
                header: "Free left",
                cell: (r) => (
                  <span className="whitespace-nowrap text-xs text-navy-600">
                    {r.freeTestsLeft ?? 0} left · {r.freeTrack === "class" ? "Class" : r.freeTrack === "entrance" ? "Entrance" : "not started"}
                  </span>
                ),
              },
              { key: "skill", header: "Skill score", align: "right", cell: (r) => (r.testsTaken ? <span className="font-semibold tabular-nums" style={{ color: scoreColor(r.skillScore) }}>{r.skillScore}</span> : "—") },
              { key: "active", header: "Last active", cell: (r) => formatRelative(r.lastActiveAt) },
              { key: "status", header: "Status", cell: (r) => (r.status === "active" ? <Badge tone="primary">Active</Badge> : <Badge tone="danger">Suspended</Badge>) },
              { key: "actions", header: "", align: "right", cell: (r) => <StudentActions student={r} onChanged={reload} /> },
            ]}
          />
        )}
      </Card>
    </RequirePermission>
  );
}
