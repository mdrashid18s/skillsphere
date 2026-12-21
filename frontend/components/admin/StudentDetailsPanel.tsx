"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, GraduationCap, Mail, MapPin, Pencil, Phone, Send, Trophy, UsersRound } from "lucide-react";
import { Modal } from "@/components/common/Modal";
import { Button } from "@/components/common/Button";
import { EmailField, MobileField, NameField } from "@/components/common/Input";
import { emailError, mobileError, nameError } from "@/utils/validation";
import { Badge } from "@/components/common/Badge";
import { CardSkeleton, ErrorState } from "@/components/common/Feedback";
import { ParentReportView } from "@/components/parent/ParentReportView";
import { useAsync } from "@/hooks/useAsync";
import { useToast } from "@/contexts/ToastContext";
import { parentService, type StudentParentDetails } from "@/services/features.service";
import { downloadFile, reportFileName, reportToPdf, sendOnWhatsApp, type ReportFiles } from "@/utils/reportPdf";
import { formatDate } from "@/utils/format";
import { ApiError } from "@/types/api";

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;
/**
 * The made report, or null while it is being made / failed. Also accepts a bare PDF File (a panel that
 * stayed open across an app update still holds that), so sending never posts an empty "pdf".
 */
const asReport = (v: ReportFiles | File | "error" | undefined): ReportFiles | null =>
  v instanceof File ? { pdf: v, preview: null } : v && v !== "error" && v.pdf instanceof Blob ? v : null;

/** "md ali" → "Md Ali" (names are often typed in lower case). */
const titleCase = (s: string) => s.trim().replace(/\s+/g, " ").replace(/(^|\s)(\p{L})/gu, (_, sp: string, ch: string) => sp + ch.toUpperCase());

/**
 * Students → click a student: their details, their parent (name, WhatsApp number, email; the admin can
 * add or correct them) and a "Send <child>'s report" button for each child of that parent (students with
 * the same parent number). The button sends the progress report as a PDF on WhatsApp.
 */
export function StudentDetailsPanel({ studentId, onClose }: { studentId: string | null; onClose: () => void }) {
  return (
    <Modal open={!!studentId} onClose={onClose} title="Student details" description="The student, their parent and the progress report for WhatsApp." size="lg">
      {studentId && <StudentDetails key={studentId} studentId={studentId} />}
    </Modal>
  );
}

/**
 * The student's details, their parent (editable) and the WhatsApp / email progress report.
 * `parentOnly`: just the parent and the report (the page already shows the student).
 */
export function StudentDetails({ studentId, parentOnly = false }: { studentId: string; parentOnly?: boolean }) {
  const { data, loading, error, reload, setData } = useAsync(() => parentService.forStudent(studentId), [studentId]);

  if (loading && !data) return <CardSkeleton label="Loading details…" lines={6} className="border-0 shadow-none" />;
  if (error || !data) return <ErrorState message={error?.message ?? "Couldn't load this student."} onRetry={reload} />;

  const s = data.student;
  return (
    <div className={parentOnly ? "grid gap-4 lg:grid-cols-2" : "space-y-5"}>
      {/* Student */}
      {!parentOnly && <section className="rounded-2xl border border-navy-100 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-display text-[17px] font-semibold capitalize text-navy-900">{s.name}</p>
            <p className="text-xs text-navy-500">Joined {formatDate(s.joinedAt, { day: "numeric", month: "short", year: "numeric" })}</p>
          </div>
          <div className="flex gap-1.5">
            {s.verified ? <Badge tone="success">Verified</Badge> : <Badge tone="warning">Unverified</Badge>}
            {s.status === "active" ? <Badge tone="primary">Active</Badge> : <Badge tone="danger">Inactive</Badge>}
          </div>
        </div>
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <Row icon={Mail} label="Email" value={s.email} />
          <Row icon={Phone} label="Mobile" value={s.mobile} />
          <Row icon={GraduationCap} label="Class" value={[s.class, s.board].filter(Boolean).join(" · ") || "—"} />
          <Row icon={Trophy} label="Entrance exam" value={s.targetExam || "—"} />
          <Row icon={MapPin} label="City" value={s.city || "—"} />
          <Row icon={GraduationCap} label="Date of birth" value={s.dateOfBirth ? formatDate(s.dateOfBirth, { day: "numeric", month: "short", year: "numeric" }) : "—"} />
        </dl>
      </section>}

      <ParentSection data={data} onSaved={setData} />
      <Reports data={data} />
    </div>
  );
}

function Row({ icon: Icon, label, value }: { icon: typeof Mail; label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Icon className="h-4 w-4 shrink-0 text-navy-400" />
      <dt className="shrink-0 text-navy-500">{label}:</dt>
      <dd className="min-w-0 truncate font-medium text-navy-800" title={value}>
        {value}
      </dd>
    </div>
  );
}

/** The parent, with an edit form for the admin. */
function ParentSection({ data, onSaved }: { data: StudentParentDetails; onSaved: (d: StudentParentDetails) => void }) {
  const toast = useToast();
  const p = data.parent;
  const [editing, setEditing] = useState(!p.mobile && !p.name);
  const [form, setForm] = useState({ name: p.name ?? "", mobile: p.mobile ?? "", email: p.email ?? "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const invalid = Object.fromEntries(
      Object.entries({ parentName: nameError(form.name, false), parentMobile: mobileError(form.mobile, false), parentEmail: emailError(form.email, false) }).filter(([, v]) => v),
    ) as Record<string, string>;
    setErrors(invalid);
    if (Object.keys(invalid).length) return;
    setSaving(true);
    try {
      onSaved(await parentService.update(data.student.id, { parentName: form.name.trim() || null, parentMobile: form.mobile.trim() || null, parentEmail: form.email.trim() || null }));
      setEditing(false);
      toast.success("Parent details saved");
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.errors).length) setErrors(Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0]])));
      else toast.error("Couldn't save", e instanceof Error ? e.message : undefined);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-navy-100 p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-[15px] font-semibold text-navy-900">
          <UsersRound className="h-4 w-4 text-navy-400" /> Parent / guardian
        </h3>
        {!editing && (
          <Button size="sm" variant="ghost" leftIcon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setEditing(true)}>
            Edit
          </Button>
        )}
      </div>
      {editing ? (
        <div className="mt-3 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <NameField label="Parent's name" required={false} value={form.name} onValueChange={(v) => setForm((f) => ({ ...f, name: v }))} error={errors.parentName} placeholder="e.g. Sunita Sharma" />
            <MobileField
              label="WhatsApp number"
              required={false}
              value={form.mobile}
              onValueChange={(v) => setForm((f) => ({ ...f, mobile: v }))}
              error={errors.parentMobile}
              hint="10 digits. Children with the same number are linked."
            />
          </div>
          <EmailField label="Parent's email (optional)" required={false} value={form.email} onValueChange={(v) => setForm((f) => ({ ...f, email: v }))} error={errors.parentEmail} />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void save()} loading={saving}>
              Save
            </Button>
            {(p.mobile || p.name) && (
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
                Cancel
              </Button>
            )}
          </div>
        </div>
      ) : (
        <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <Row icon={UsersRound} label="Name" value={p.name || "—"} />
          <Row icon={Phone} label="WhatsApp" value={p.mobile ? `+91 ${p.mobile}` : "—"} />
          <Row icon={Mail} label="Email" value={p.email || "—"} />
        </dl>
      )}
    </section>
  );
}

/** One "Send <child>'s report" button per child of this parent; the PDFs are made in the background. */
function Reports({ data }: { data: StudentParentDetails }) {
  const toast = useToast();
  const refs = useRef<Record<string, HTMLDivElement | null>>({});
  const [files, setFiles] = useState<Record<string, ReportFiles | File | "error">>({});
  const [mounted, setMounted] = useState(false);
  const mobile = data.parent.mobile;
  const canSend = !!(mobile || data.parent.email);
  const reportsKey = data.children.map((c) => `${c.id}:${c.report.generatedAt}`).join("|");

  useEffect(() => setMounted(true), []);

  // Make each child's PDF once the hidden copies are on the page (sending must happen straight from the click).
  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    setFiles({});
    (async () => {
      for (const c of data.children) {
        const el = refs.current[c.id];
        if (!el) continue;
        try {
          const file = await reportToPdf(el, reportFileName(c.name));
          if (!cancelled) setFiles((f) => ({ ...f, [c.id]: file }));
        } catch {
          if (!cancelled) setFiles((f) => ({ ...f, [c.id]: "error" }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, reportsKey]);

  const send = async (child: StudentParentDetails["children"][number]) => {
    const file = asReport(files[child.id]);
    if (!canSend || !file) return;
    const message = `Hello${data.parent.name ? ` ${titleCase(data.parent.name)}` : ""}, here is ${titleCase(firstName(child.name))}'s progress report from SkillSphere.`;
    // Upload straight away (no waiting before WhatsApp opens): it gives the WhatsApp link and emails the PDF to the parent.
    const upload = parentService.uploadPdf(child.id, file.pdf, file.preview);
    upload.catch(() => undefined);
    const emailNote = (to: string | null | undefined) => (to ? ` The PDF was also emailed to ${to}.` : "");
    try {
      if (!mobile) {
        const r = await upload;
        if (r.emailedTo) toast.success("Report emailed", `The PDF was sent to ${r.emailedTo}.`);
        else toast.error("Nowhere to send", "Add the parent's WhatsApp number or email above.");
        return;
      }
      const sent = await sendOnWhatsApp(file.pdf, mobile, message, async () => (await upload).url);
      const r = await upload.catch(() => null);
      if (sent.how === "link") toast.info("WhatsApp opened", `The message to +91 ${mobile} has the report picture and PDF link. Press send in WhatsApp.${emailNote(r?.emailedTo)}`, 9000);
      else if (r?.emailedTo) toast.success("Report emailed", `The PDF was also sent to ${r.emailedTo}.`);
    } catch (e) {
      // The share screen was closed without sending.
      if (!(e instanceof DOMException && e.name === "AbortError")) toast.error("Couldn't send the report", e instanceof Error ? e.message : undefined);
    }
  };

  return (
    <section className="rounded-2xl border border-navy-100 p-4">
      <h3 className="font-display text-[15px] font-semibold text-navy-900">Progress report on WhatsApp and email</h3>
      <p className="mt-1 text-sm text-navy-500">
        {canSend
          ? `${data.children.length > 1 ? `${data.children.length} children are linked to this parent. ` : ""}${
              mobile ? "WhatsApp gets the report picture and a link to the PDF (works for 7 days)" : "No WhatsApp number, so the report goes by email only"
            }${data.parent.email ? `; the PDF is also emailed to ${data.parent.email}.` : "."}`
          : "Add the parent's WhatsApp number or email above to send the report."}
      </p>
      <div className="mt-3 flex flex-col gap-2">
        {data.children.map((c) => {
          const file = asReport(files[c.id]);
          const ready = !!file;
          return (
            <div key={c.id} className="flex flex-wrap items-center gap-2">
              <Button
                className="bg-[#1FAF38] text-white hover:bg-[#189A30] hover:text-white"
                leftIcon={<Send className="h-4 w-4" />}
                disabled={!canSend || !ready}
                loading={!files[c.id]}
                onClick={() => void send(c)}
              >
                <span className="capitalize">Send {firstName(c.name)}&rsquo;s report</span>
              </Button>
              <Button variant="ghost" size="sm" leftIcon={<Download className="h-4 w-4" />} disabled={!ready} onClick={() => file && downloadFile(file.pdf)}>
                PDF
              </Button>
              {files[c.id] === "error" && <span className="text-xs text-danger-700">Couldn&rsquo;t make the PDF. Close and open the student again.</span>}
              {c.id !== data.student.id && <span className="text-xs text-navy-500">Sibling: {c.name}</span>}
            </div>
          );
        })}
      </div>

      {/* Hidden full-size copies of each report: the PDF is a picture of these. */}
      {mounted &&
        createPortal(
          <div aria-hidden style={{ position: "fixed", left: -12000, top: 0, width: 960, pointerEvents: "none" }}>
            {data.children.map((c) => (
              <div key={c.id} style={{ width: 960 }}>
                <ParentReportView
                  ref={(el) => {
                    refs.current[c.id] = el;
                  }}
                  report={c.report}
                  studentName={c.name}
                />
              </div>
            ))}
          </div>,
          document.body,
        )}
    </section>
  );
}
