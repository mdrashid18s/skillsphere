"use client";

import { useMemo, useState, type MouseEvent } from "react";
import Link from "next/link";
import { useRouter } from "@/hooks/useNavRouter";
import { ChevronRight, CircleCheck, Download, Loader2, Users } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { adminService } from "@/services/admin.service";
import { adminSubscriptionService } from "@/services/subscription.service";
import { RequirePermission } from "@/components/admin/AdminShell";
import { DataTable } from "@/components/admin/DataTable";
import { SelectMenu } from "@/components/common/SelectMenu";
import { usePageSearch } from "@/contexts/PageSearchContext";
import { formatStudentId } from "@/utils/format";
import { Card } from "@/components/common/Card";
import { Badge, StudentIdBadge } from "@/components/common/Badge";
import { Avatar } from "@/components/common/Avatar";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { PlanCount } from "@/components/admin/PlanCount";
import { Button } from "@/components/common/Button";
import { useToast } from "@/contexts/ToastContext";
import { adminReportsService } from "@/services/extras.service";

/** Clicks on a cell's own controls (status, links) don't open the student's page. */
const stop = (e: MouseEvent) => e.stopPropagation();

/** All students as a CSV file that opens in Excel. */
function ExportStudentsButton() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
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
      Export
    </Button>
  );
}

export default function AdminStudentsPage() {
  const toast = useToast();
  const { data, loading, error, reload, setData } = useAsync(() => adminService.students(), []);
  const { data: catalog } = useAsync(() => adminService.catalog(), []);
  const [q] = usePageSearch("Search students by name, ID or email");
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
        const matchQ = !t || s.name.toLowerCase().includes(t) || s.email.toLowerCase().includes(t) || formatStudentId(s.code).toLowerCase().includes(t);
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
      <div className="mb-3.5 flex items-center justify-between gap-3 sm:mb-4">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-navy-900 sm:text-[23px]">Students</h1>
          <p className="mt-0.5 truncate text-[13px] text-navy-400 sm:text-[13.5px]">Registered students, plans and tests.</p>
        </div>
        <div className="shrink-0">
          <ExportStudentsButton />
        </div>
      </div>
      {/* Phones/tablets: no outer box: the filters, then one card per student. Desktop: one card with the table. */}
      <Card className="max-lg:rounded-none max-lg:border-0 max-lg:bg-transparent max-lg:shadow-none">
        <div className="flex flex-wrap items-center justify-end gap-2 pb-2.5 lg:border-b lg:border-navy-100 lg:p-4">
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <SelectMenu
              size="sm"
              value={track}
              onChange={(v) => {
                setTrack(v as "all" | "class" | "entrance");
                setScope("all");
              }}
              ariaLabel="Filter by Class or Entrance"
              className="w-full sm:w-40"
              options={[
                { value: "all", label: "Class & Entrance" },
                { value: "class", label: "Class" },
                { value: "entrance", label: "Entrance" },
              ]}
            />

            {track === "class" && (
              <SelectMenu
                size="sm"
                align="right"
                value={scope}
                onChange={setScope}
                ariaLabel="Filter by specific class"
                className="w-full sm:w-36"
                options={[
                  { value: "all", label: "All classes" },
                  ...classOptions.map((lvl) => ({ value: String(lvl), label: `Class ${lvl}` })),
                ]}
              />
            )}

            {track === "entrance" && (
              <SelectMenu
                size="sm"
                align="right"
                value={scope}
                onChange={setScope}
                ariaLabel="Filter by specific entrance exam"
                className="w-full sm:w-44"
                options={[
                  { value: "all", label: "All entrance exams" },
                  ...examOptions.map((ex) => ({ value: ex, label: ex })),
                ]}
              />
            )}

            <SelectMenu
              size="sm"
              align="right"
              value={status}
              onChange={setStatus}
              ariaLabel="Filter by status"
              className={track === "all" ? "w-full sm:w-36" : "col-span-2 w-full sm:col-span-1 sm:w-36"}
              options={[
                { value: "all", label: "All students" },
                { value: "active", label: "Active" },
                { value: "suspended", label: "Inactive" },
              ]}
            />
          </div>
        </div>
        {loading ? (
          <CardSkeleton label="Loading students…" lines={6} className="border-0 shadow-none" />
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error.message} onRetry={reload} />
          </div>
        ) : (
          <DataTable
            dense
            cards
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => router.push(`/dashboard/students/${r.id}`)}
            empty={<EmptyState icon={<Users className="h-5 w-5" />} title="No students found" description="Try a different search or filter." />}
            columns={[
              {
                key: "name",
                header: "Student",
                cell: (r) => (
                  <Link href={`/dashboard/students/${r.id}`} onClick={stop} className="group flex items-center gap-2.5 text-left" title="Open the student's page">
                    <Avatar name={r.name} size="sm" className="max-lg:hidden" />
                    <div className="min-w-0 leading-tight lg:max-w-[260px]">
                      <p className="flex min-w-0 flex-wrap items-center gap-1.5 lg:flex-nowrap">
                        <span className="truncate font-medium capitalize text-navy-900 group-hover:text-royal-700 group-hover:underline">{r.name}</span>
                        <StudentIdBadge id={r.code} className="lg:hidden" />
                      </p>
                      {/* Mobile cards: only show phone number below name; desktop keeps verified email. */}
                      <p className="mt-0.5 text-xs tabular-nums text-navy-500 lg:hidden">{r.mobile || "—"}</p>
                      {/* Only OTP-verified students are listed. */}
                      <p className="mt-0.5 hidden min-w-0 items-center gap-1 text-xs text-navy-500 lg:flex" title={`${r.email} · email verified`}>
                        <span className="truncate">{r.email}</span>
                        <CircleCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-label="Email verified" />
                      </p>
                    </div>
                  </Link>
                ),
              },
              {
                key: "studentId",
                header: "ID",
                mobile: "hide",
                className: "px-3",
                cell: (r) => <StudentIdBadge id={r.code} />,
              },
              { key: "mobile", header: "Mobile", mobile: "hide", className: "px-3", cell: (r) => <span className="whitespace-nowrap tabular-nums">{r.mobile || <span className="text-navy-400">—</span>}</span> },
              // Only the count here: marks, free tests and plan details are on the student's page.
              { key: "tests", header: "Tests", align: "right", mobile: "hide", className: "px-3", cell: (r) => <span className="font-semibold text-navy-900">{r.testsTaken}</span> },
              {
                key: "status",
                header: "Status",
                mobile: "hide",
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
                key: "plans",
                header: "Plan",
                align: "right",
                mobile: "hide",
                className: "px-3",
                cell: (r) => <PlanCount plans={(r.plans ?? []).map((p) => p.planName)} pending={r.pendingPlans ?? []} />,
              },
              {
                key: "view",
                header: "",
                align: "right",
                mobile: "actions",
                className: "px-3",
                cell: (r) => (
                  <Link
                    href={`/dashboard/students/${r.id}`}
                    onClick={stop}
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold text-royal-700 hover:bg-royal-50"
                  >
                    View profile <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                ),
              },
            ]}
          />
        )}
      </Card>
    </RequirePermission>
  );
}
