"use client";

import { scoreColor } from "@/utils/scoreColor";
import { useMemo, useState } from "react";
import { Download, Loader2, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { adminSubscriptionService } from "@/services/subscription.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable, SearchInput, selectSm } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card } from "@/components/common/Card";
import { Badge } from "@/components/common/Badge";
import { Avatar } from "@/components/common/Avatar";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { formatDate, formatRelative } from "@/utils/format";
import { StudentActions } from "@/components/admin/StudentActions";
import { StudentDetailsPanel } from "@/components/admin/StudentDetailsPanel";
import { Button } from "@/components/common/Button";
import { useToast } from "@/contexts/ToastContext";
import { adminReportsService } from "@/services/extras.service";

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
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => adminService.students(), []);
  const { data: catalog } = useAsync(() => adminService.catalog(), []);
  const [q, setQ] = useState("");
  const [track, setTrack] = useState<"all" | "class" | "entrance">("all");
  const [scope, setScope] = useState("all");
  const [status, setStatus] = useState("all");
  const [togglingId, setTogglingId] = useState<string | null>(null);
  // The student whose details (with parent and WhatsApp report) are open.
  const [openId, setOpenId] = useState<string | null>(null);

  const toggleStudentStatus = async (s: NonNullable<typeof data>[number]) => {
    if (togglingId) return;
    const nextStatus = s.status === "active" ? "suspended" : "active";
    setTogglingId(s.id);
    // Optimistically update just this row cleanly without refreshing the table
    setData((prev) => (prev ?? []).map((item) => (item.id === s.id ? { ...item, status: nextStatus } : item)));
    try {
      await adminSubscriptionService.setStudentStatus(s.id, nextStatus);
      toast.success(nextStatus === "active" ? `${s.name} activated` : `${s.name} marked inactive`);
    } catch (e) {
      setData((prev) => (prev ?? []).map((item) => (item.id === s.id ? { ...item, status: s.status } : item)));
      toast.error("Couldn't update status", e instanceof Error ? e.message : undefined);
    } finally {
      setTogglingId(null);
    }
  };

  const classOptions = useMemo(() => {
    const levels = new Set<number>((catalog?.classes ?? []).map((c) => c.level));
    for (const s of data ?? []) {
      if (s.currentClass != null) levels.add(s.currentClass);
    }
    return [...levels].sort((a, b) => a - b);
  }, [catalog, data]);

  const examOptions = useMemo(() => {
    const names = new Set<string>((catalog?.exams ?? []).map((e) => e.shortName));
    for (const s of data ?? []) {
      if (s.targetExam) names.add(s.targetExam);
    }
    return [...names];
  }, [catalog, data]);

  const rows = useMemo(
    () =>
      (data ?? []).filter((s) => {
        const t = q.trim().toLowerCase();
        const matchQ = !t || s.name.toLowerCase().includes(t) || s.email.toLowerCase().includes(t);
        const matchStatus = status === "all" || (status === "unverified" ? !s.verified : s.status === status);
        if (!matchQ || !matchStatus) return false;

        if (track === "class") {
          const isClassStudent = s.currentClass != null || s.freeTrack === "class";
          if (!isClassStudent) return false;
          if (scope !== "all" && s.currentClass !== Number(scope)) return false;
        } else if (track === "entrance") {
          const isExamStudent = Boolean(s.targetExam) || s.freeTrack === "entrance";
          if (!isExamStudent) return false;
          if (scope !== "all" && (s.targetExam ?? "").toLowerCase() !== scope.toLowerCase()) return false;
        }
        return true;
      }),
    [data, q, status, track, scope],
  );

  return (
    <RequirePermission perm="students.manage">
      <PageHeader title="Students" description="Every registered student with their tests, free tests and plan. Click a name for their parent and the WhatsApp report." action={<ExportStudentsButton />} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={q} onChange={setQ} placeholder="Search name or email" />
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={track}
              onChange={(e) => {
                setTrack(e.target.value as "all" | "class" | "entrance");
                setScope("all");
              }}
              className={selectSm}
              aria-label="Filter by Class or Entrance"
            >
              <option value="all">Class & Entrance (All)</option>
              <option value="class">Class</option>
              <option value="entrance">Entrance</option>
            </select>

            {track === "class" && (
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className={selectSm}
                aria-label="Filter by specific class"
              >
                <option value="all">All classes</option>
                {classOptions.map((lvl) => (
                  <option key={lvl} value={String(lvl)}>
                    Class {lvl}
                  </option>
                ))}
              </select>
            )}

            {track === "entrance" && (
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className={selectSm}
                aria-label="Filter by specific entrance exam"
              >
                <option value="all">All entrance exams</option>
                {examOptions.map((ex) => (
                  <option key={ex} value={ex}>
                    {ex}
                  </option>
                ))}
              </select>
            )}

            <select value={status} onChange={(e) => setStatus(e.target.value)} className={selectSm} aria-label="Filter by status">
              <option value="all">All students</option>
              <option value="active">Active</option>
              <option value="suspended">Inactive</option>
              <option value="unverified">Unverified email</option>
            </select>
          </div>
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
                  <button type="button" onClick={() => setOpenId(r.id)} className="group flex items-center gap-3 text-left" title="Student, parent and WhatsApp report">
                    <Avatar name={r.name} size="sm" />
                    <div>
                      <p className="font-medium text-navy-900 group-hover:text-royal-700 group-hover:underline">{r.name}</p>
                      <p className="text-xs text-navy-500">
                        {r.email}
                        {(r.currentClass || r.targetExam) && (
                          <span className="text-navy-400"> · {[r.currentClass ? `Class ${r.currentClass}` : null, r.targetExam].filter(Boolean).join(" · ")}</span>
                        )}
                      </p>
                    </div>
                  </button>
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
              {
                key: "overall",
                header: "Overall %",
                align: "right",
                cell: (r) =>
                  r.testsTaken && r.overallPercent != null ? (
                    <span className="font-semibold tabular-nums" style={{ color: scoreColor(r.overallPercent, 100) }}>
                      {Number(r.overallPercent).toFixed(1)}%
                    </span>
                  ) : (
                    "—"
                  ),
              },
              { key: "active", header: "Last active", cell: (r) => formatRelative(r.lastActiveAt) },
              {
                key: "status",
                header: "Status",
                cell: (r) => {
                  const busy = togglingId === r.id;
                  const active = r.status === "active";
                  return (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void toggleStudentStatus(r)}
                      title={active ? "Click to mark Inactive" : "Click to mark Active"}
                      aria-label={active ? `Mark ${r.name} inactive` : `Mark ${r.name} active`}
                      className="cursor-pointer disabled:cursor-wait"
                    >
                      <Badge
                        tone={active ? "primary" : "danger"}
                        className="transition hover:opacity-85"
                        icon={busy ? <Loader2 className="h-3 w-3 animate-spin" /> : undefined}
                      >
                        {active ? "Active" : "Inactive"}
                      </Badge>
                    </button>
                  );
                },
              },
              {
                key: "actions",
                header: "Plan",
                align: "right",
                cell: (r) => (
                  <StudentActions
                    student={r}
                    onChanged={() => {
                      void adminService.students().then(setData).catch(() => {});
                    }}
                  />
                ),
              },
            ]}
          />
        )}
      </Card>
      <StudentDetailsPanel studentId={openId} onClose={() => setOpenId(null)} />
    </RequirePermission>
  );
}
