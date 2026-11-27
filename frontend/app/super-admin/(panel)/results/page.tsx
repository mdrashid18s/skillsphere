"use client";

import { useMemo, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable, SearchInput } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { formatDate } from "@/utils/format";

export default function AdminResultsPage() {
  const { data, loading, error, reload } = useAsync(() => adminService.results(), []);
  const [q, setQ] = useState("");
  const rows = useMemo(() => (data ?? []).filter((r) => `${r.student} ${r.title}`.toLowerCase().includes(q.trim().toLowerCase())), [data, q]);

  return (
    <RequirePermission perm="results.view">
      <PageHeader title="Test results" description="Every test submitted by students." />
      <Card>
        <div className="border-b border-navy-100 p-4">
          <SearchInput value={q} onChange={setQ} placeholder="Search student or test" />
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
            rowKey={(r) => r.attemptId}
            empty={<EmptyState icon={<ClipboardCheck className="h-5 w-5" />} title="No results yet" description="Submitted tests will appear here." />}
            columns={[
              { key: "student", header: "Student", cell: (r) => <span className="font-medium text-navy-900">{r.student}</span> },
              { key: "test", header: "Test", cell: (r) => <span className="line-clamp-1">{r.title}</span> },
              { key: "score", header: "Score", align: "right", cell: (r) => `${r.score}/${r.maxScore}` },
              { key: "acc", header: "Accuracy", align: "right", cell: (r) => `${r.accuracy}%` },
              {
                key: "focus",
                header: "Left test window",
                align: "right",
                cell: (r) => (r.focusLosses ? <Badge tone={r.focusLosses >= 3 ? "danger" : "warning"}>{r.focusLosses}×</Badge> : <span className="text-navy-400">—</span>),
              },
              {
                key: "late",
                header: "Synced after time up",
                align: "right",
                cell: (r) =>
                  r.lateAnswers ? (
                    <span title="Answers chosen before time ran out while the student was offline, saved after reconnecting">
                      <Badge tone="warning">{r.lateAnswers}</Badge>
                    </span>
                  ) : (
                    <span className="text-navy-400">—</span>
                  ),
              },
              {
                key: "status",
                header: "Submission",
                cell: (r) =>
                  r.submitReason === "left_window" ? (
                    <Badge tone="danger">Auto (left test screen)</Badge>
                  ) : r.status === "auto_submitted" ? (
                    <Badge tone="warning">Auto (time up)</Badge>
                  ) : (
                    <Badge tone="success">Manual</Badge>
                  ),
              },
              { key: "date", header: "Submitted", cell: (r) => formatDate(r.submittedAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) },
            ]}
          />
        )}
      </Card>
    </RequirePermission>
  );
}
