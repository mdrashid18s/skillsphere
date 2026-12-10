"use client";

import { useMemo, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CircleCheck, Download, Loader2, Users } from "lucide-react";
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
import { StudentActions } from "@/components/admin/StudentActions";
import { Button } from "@/components/common/Button";
import { useToast } from "@/contexts/ToastContext";
import { adminReportsService } from "@/services/extras.service";

/** Clicks on a cell's own controls (status, plans, actions) don't open the student's page. */
const stop = (e: MouseEvent) => e.stopPropagation();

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
  const router = useRouter();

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
        const matchStatus = status === "all" || s.status === status;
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
    <RequirePermission perm="students">
      <PageHeader title="Students" description="Every registered student. A gold crown means they have a plan. Click a student for their tests, marks, rank, free tests and plans." action={<ExportStudentsButton />} />
      <Card>
        <div className="flex flex-col gap-3 border-b border-navy-100 p-4 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput value={q} onChange={setQ} placeholder="Search name or email" />
          {/* Phones: the filters sit two per row under the search box. */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <select
              value={track}
              onChange={(e) => {
                setTrack(e.target.value as "all" | "class" | "entrance");
                setScope("all");
              }}
              className={`${selectSm} w-full min-w-0 sm:w-auto`}
              aria-label="Filter by Class or Entrance"
            >
              <option value="all">Class & Entrance</option>
              <option value="class">Class</option>
              <option value="entrance">Entrance</option>
            </select>

            {track === "class" && (
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value)}
                className={`${selectSm} w-full min-w-0 sm:w-auto`}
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
                className={`${selectSm} w-full min-w-0 sm:w-auto`}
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

            <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${selectSm} w-full min-w-0 sm:w-auto`} aria-label="Filter by status">
              <option value="all">All students</option>
              <option value="active">Active</option>
              <option value="suspended">Inactive</option>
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
            dense
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => router.push(`/super-admin/students/${r.id}`)}
            empty={<EmptyState icon={<Users className="h-5 w-5" />} title="No students found" description="Try a different search or filter." />}
            columns={[
              {
                key: "name",
                header: "Student",
                cell: (r) => (
                  <Link href={`/super-admin/students/${r.id}`} onClick={stop} className="group flex items-center gap-2.5 text-left" title="Open the student's page">
                    <Avatar name={r.name} size="sm" />
                    <div className="min-w-0 max-w-[240px] leading-tight">
                      <p className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-medium capitalize text-navy-900 group-hover:text-royal-700 group-hover:underline">{r.name}</span>
                        {(r.currentClass || r.targetExam) && (
                          <span className="shrink-0 rounded bg-navy-50 px-1.5 text-[10px] font-semibold text-navy-500">{[r.currentClass ? `Class ${r.currentClass}` : null, r.targetExam].filter(Boolean).join(" · ")}</span>
                        )}
                      </p>
                      {/* Only OTP-verified students are listed. */}
                      <p className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-navy-500" title={`${r.email} · email verified`}>
                        <span className="truncate">{r.email}</span>
                        <CircleCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-label="Email verified" />
                      </p>
                    </div>
                  </Link>
                ),
              },
              { key: "mobile", header: "Mobile", className: "px-3", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.mobile || <span className="text-navy-400">—</span>}</span> },
              // Only the count here: marks, free tests and plan details are on the student's page.
              { key: "tests", header: "Tests", align: "right", className: "px-3", cell: (r) => <span className="font-semibold text-navy-900">{r.testsTaken}</span> },
              {
                key: "status",
                header: "Status",
                className: "px-3",
                cell: (r) => {
                  const busy = togglingId === r.id;
                  const active = r.status === "active";
                  return (
                    <div onClick={stop} className="whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleStudentStatus(r)}
                        title={active ? "Click to mark Inactive" : "Click to mark Active"}
                        aria-label={active ? `Mark ${r.name} inactive` : `Mark ${r.name} active`}
                        className="cursor-pointer disabled:cursor-wait"
                      >
                        <Badge tone={active ? "primary" : "danger"} className="transition hover:opacity-85" icon={busy ? <Loader2 className="h-3 w-3 animate-spin" /> : undefined}>
                          {active ? "Active" : "Inactive"}
                        </Badge>
                      </button>
                    </div>
                  );
                },
              },
              {
                key: "actions",
                header: "Plan",
                align: "right",
                cell: (r) => (
                  // Phone cards: the negative margin lines the button's text up with its label; the tap area stays.
                  <div onClick={stop} className="-my-1.5 -ml-2 inline-flex align-top md:m-0">

                    <StudentActions
                      student={r}
                      showStatus
                      onChanged={() => {
                        // Refresh only this student's row (the rest of the table stays as it is).
                        void adminService
                          .students()
                          .then((list) => {
                            const fresh = list.find((x) => x.id === r.id);
                            if (fresh) setData((prev) => (prev ?? []).map((x) => (x.id === r.id ? fresh : x)));
                          })
                          .catch(() => {});
                      }}
                    />
                  </div>
                ),
              },
            ]}
          />
        )}
      </Card>
    </RequirePermission>
  );
}
