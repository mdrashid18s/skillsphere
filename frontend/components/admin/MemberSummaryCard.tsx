"use client";

import { useState } from "react";
import { KeyRound, Mail, Phone } from "lucide-react";
import type { StaffMember } from "@/types/admin";
import { ApiError } from "@/types/api";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { StatusToggleButton } from "@/components/admin/StatusToggleButton";
import { Card } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { PasswordField } from "@/components/common/Input";

/** At least 8 characters with a letter and a digit (same as the server). */
const passwordError = (p: string) => (p.length < 8 || !/[A-Za-z]/.test(p) || !/\d/.test(p) ? "At least 8 characters, with letters and numbers." : undefined);

/**
 * Team → a member's page, top card: contact, questions written / reviewed, sign-in status (on/off)
 * and a new password. The Team list shows only the name, role and status; everything else is here.
 */
export function MemberSummaryCard({ member, onChange }: { member: StaffMember; onChange: (m: StaffMember) => void }) {
  const toast = useToast();
  const [toggling, setToggling] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const active = member.status === "active";

  const toggle = async () => {
    setToggling(true);
    try {
      const res = await adminService.updateStaff(member.id, { status: active ? "suspended" : "active" });
      onChange(res);
      toast.success(res.status === "active" ? `${res.name} can sign in again` : `${res.name} is suspended`, res.status === "active" ? undefined : "They were signed out and can’t sign in until you turn them back on.");
    } catch (e) {
      toast.error("Couldn’t update", e instanceof Error ? e.message : undefined);
    } finally {
      setToggling(false);
    }
  };

  return (
    <Card className="p-3.5 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="min-w-0 space-y-1 text-sm text-navy-600">
          <p className="flex min-w-0 items-center gap-2">
            <Mail className="h-4 w-4 shrink-0 text-navy-400" aria-hidden />
            <span className="min-w-0 break-all">{member.email}</span>
          </p>
          <p className="flex items-center gap-2 tabular-nums">
            <Phone className="h-4 w-4 shrink-0 text-navy-400" aria-hidden />
            +91 {member.mobile}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusToggleButton
            active={active}
            busy={toggling}
            label={active ? "Active" : "Suspended"}
            title={active ? "Click to suspend (signs them out)" : "Click to let them sign in again"}
            onToggle={() => void toggle()}
          />
          <Button type="button" size="sm" variant="outline" leftIcon={<KeyRound />} onClick={() => setResetOpen(true)}>
            New password
          </Button>
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-navy-100 pt-3 sm:max-w-sm">
        <div className="rounded-xl bg-surface px-3 py-2">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Questions written</dt>
          <dd className="font-display text-lg font-bold tabular-nums text-navy-900">{member.written.toLocaleString("en-IN")}</dd>
        </div>
        <div className="rounded-xl bg-surface px-3 py-2">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Reviewed</dt>
          <dd className="font-display text-lg font-bold tabular-nums text-navy-900">{member.reviewed.toLocaleString("en-IN")}</dd>
        </div>
      </dl>
      <PasswordModal
        member={resetOpen ? member : null}
        onClose={() => setResetOpen(false)}
        onSaved={(m) => {
          setResetOpen(false);
          toast.success("Password changed", `Share the new password with ${m.name}. They were signed out.`);
        }}
      />
    </Card>
  );
}

function PasswordModal({ member, onClose, onSaved }: { member: StaffMember | null; onClose: () => void; onSaved: (m: StaffMember) => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!member) return;
    const er = passwordError(password);
    setError(er);
    if (er) return;
    setSaving(true);
    try {
      const m = await adminService.updateStaff(member.id, { password });
      setPassword("");
      onSaved(m);
    } catch (e) {
      setError(e instanceof ApiError ? (e.field("password") ?? e.message) : "Couldn’t change the password.");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      open={!!member}
      onClose={onClose}
      locked={saving}
      size="sm"
      title={`New password for ${member?.name ?? ""}`}
      description="They are signed out and sign in again with the new password."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button leftIcon={<KeyRound />} loading={saving} onClick={() => void save()}>
            Change password
          </Button>
        </>
      }
    >
      <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => (setPassword(e.target.value), setError(undefined))} error={error} data-autofocus />
    </Modal>
  );
}
