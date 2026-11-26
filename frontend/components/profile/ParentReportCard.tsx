"use client";

import { useEffect, useState } from "react";
import { Copy, RefreshCw, Send, UsersRound } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { Field } from "@/components/common/Input";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/contexts/ConfirmContext";
import { parentService, type ParentSettings } from "@/services/features.service";
import { ApiError } from "@/types/api";

/** Parent / guardian: weekly progress email and a private link to a read-only progress page. */
export function ParentReportCard() {
  const toast = useToast();
  const confirm = useConfirm();
  const [s, setS] = useState<ParentSettings | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [weekly, setWeekly] = useState(true);
  const [err, setErr] = useState<string | undefined>();
  const [busy, setBusy] = useState<"save" | "send" | "link" | null>(null);

  const apply = (x: ParentSettings) => {
    setS(x);
    setName(x.parentName ?? "");
    setEmail(x.parentEmail ?? "");
    setWeekly(x.parentEmail ? x.weekly : true);
  };

  useEffect(() => {
    parentService.settings().then(apply).catch(() => undefined);
  }, []);

  const dirty = !!s && (name.trim() !== (s.parentName ?? "") || email.trim().toLowerCase() !== (s.parentEmail ?? "") || (!!email.trim() && weekly !== s.weekly));

  const save = async () => {
    setBusy("save");
    setErr(undefined);
    try {
      apply(await parentService.update({ parentName: name.trim() || null, parentEmail: email.trim() || null, weekly }));
      toast.success("Saved", email.trim() ? (weekly ? `A progress report goes to ${email.trim()} every Sunday evening.` : "Weekly email is off. You can still send the report any time.") : "Parent email removed.");
    } catch (e) {
      if (e instanceof ApiError) setErr(e.errors.parentEmail?.[0] ?? e.message);
      else toast.error("Couldn't save", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    setBusy("send");
    try {
      await parentService.send();
      toast.success("Report sent", `Emailed to ${s?.parentEmail}.`);
    } catch (e) {
      toast.error("Couldn't send", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  const copy = async () => {
    if (!s) return;
    try {
      await navigator.clipboard.writeText(s.link);
      toast.success("Link copied", "Share it with your parent on WhatsApp or SMS.");
    } catch {
      toast.info("Copy this link", s.link);
    }
  };

  const newLink = async () => {
    const ok = await confirm({ title: "Make a new link?", message: "The old link will stop working. Share the new one with your parent.", confirmLabel: "Make new link" });
    if (!ok) return;
    setBusy("link");
    try {
      apply(await parentService.newLink());
      toast.success("New link ready", "The old link no longer works.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card>
      <CardHeader title="Parent report" subtitle="Keep your parent in the loop: a weekly email and a private progress page. Only your first name and study numbers are shared." action={<UsersRound className="h-5 w-5 text-navy-400" />} />
      <CardBody className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Parent's name (optional)" value={name} onChange={(e) => setName(e.target.value.slice(0, 120))} placeholder="e.g. Mrs Sharma" />
          <Field label="Parent's email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="parent@example.com" error={err} />
        </div>
        <label className="flex cursor-pointer items-center gap-3 text-sm text-navy-700">
          <input type="checkbox" checked={weekly} onChange={(e) => setWeekly(e.target.checked)} className="h-4 w-4 rounded border-navy-300 text-navy-900" />
          Email my parent a progress report every Sunday evening
        </label>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save()} loading={busy === "save"} disabled={!dirty}>
            Save
          </Button>
          <Button variant="outline" leftIcon={<Send className="h-4 w-4" />} onClick={() => void send()} loading={busy === "send"} disabled={!s?.parentEmail || dirty}>
            Send report now
          </Button>
        </div>
        {s && (
          <div className="rounded-xl border border-navy-100 bg-surface p-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-navy-500">Private link for your parent</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-white px-3 py-2 text-xs text-navy-700 ring-1 ring-inset ring-navy-100">{s.link}</code>
              <Button size="sm" variant="outline" leftIcon={<Copy className="h-4 w-4" />} onClick={() => void copy()}>
                Copy
              </Button>
              <Button size="sm" variant="ghost" leftIcon={<RefreshCw className="h-4 w-4" />} onClick={() => void newLink()} loading={busy === "link"}>
                New link
              </Button>
            </div>
            <p className="mt-2 text-xs text-navy-500">Anyone with this link can see your progress page, no sign-in needed. Make a new link if it was shared by mistake.</p>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
