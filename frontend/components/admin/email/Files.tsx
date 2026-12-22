"use client";

import { useRef, useState } from "react";
import { FileText, ImagePlus, Paperclip, Undo2, X } from "lucide-react";
import { Button } from "@/components/common/Button";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Toggle } from "@/components/common/Toggle";
import { useConfirm } from "@/contexts/ConfirmContext";
import { useToast } from "@/contexts/ToastContext";
import { useAction } from "@/hooks/useAction";
import { fileError, fileSize, IMAGE_TYPES, MAX_PDFS } from "@/utils/emailForm";
import { withBase } from "@/utils/paths";
import { emailService } from "@/services/email.service";
import type { EmailFile, EmailForm } from "@/types/email";
import { defaultLogo } from "./EmailPage";

/** Checks and uploads files one after the other. */
export function useUpload() {
  const toast = useToast();
  const [busy, setBusy] = useState<EmailFile["kind"] | null>(null);
  const upload = async (files: File[], kind: EmailFile["kind"]): Promise<EmailFile[]> => {
    const done: EmailFile[] = [];
    setBusy(kind);
    for (const file of files) {
      const problem = fileError(file, kind);
      try {
        if (problem) throw new Error(problem);
        done.push(await emailService.upload(kind, file));
      } catch (e) {
        toast.error(`“${file.name}” was not added`, e instanceof Error ? e.message : undefined);
      }
    }
    setBusy(null);
    return done;
  };
  return { busy, upload };
}

/** A hidden file box; `open` shows the computer's window to choose. */
export function useFilePicker(accept: string, multiple: boolean, label: string, onFiles: (files: File[]) => void) {
  const input = useRef<HTMLInputElement>(null);
  const element = (
    <input
      ref={input}
      type="file"
      accept={accept}
      multiple={multiple}
      aria-label={label}
      tabIndex={-1}
      className="sr-only"
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = ""; // choosing the same file again must work
        if (files.length) onFiles(files);
      }}
    />
  );
  return { element, open: () => input.current?.click() };
}

export function LogoCard({ form, set }: { form: EmailForm; set: (patch: Partial<EmailForm>) => void }) {
  const { logo } = form;
  const own = defaultLogo(form.design);
  const { busy, upload } = useUpload();
  const action = useAction();
  const confirm = useConfirm();
  const change = (patch: Partial<EmailForm["logo"]>) => set({ logo: { ...logo, ...patch } });
  const picker = useFilePicker(IMAGE_TYPES.join(","), false, "Choose a logo", async (files) => {
    const [file] = await upload(files, "image");
    // Most logos have the name in them.
    if (file) change({ file, name: false });
  });
  const everywhere = async () => {
    if (!(await confirm({ title: "Use this logo in every email?", message: "The logo, its size and its place change in all templates of all emails, also in the ones in use.", confirmLabel: "Use everywhere" }))) return;
    void action.run("logo", () => emailService.setLogo({ ...logo, file: logo.file?.id ?? null }), "Every email has this logo now");
  };
  return (
    <Card className="no-hover">
      <CardHeader title="Logo" />
      <CardBody className="space-y-3.5">
        {picker.element}
        <div className="flex items-center gap-3">
          <div className="grid h-16 w-24 shrink-0 place-items-center rounded-xl bg-surface p-2 ring-1 ring-inset ring-navy-100">
            {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded picture */}
            <img src={logo.file?.url ?? withBase("/logo-mark.png")} alt="Logo in use" className="h-12 w-20 object-contain" />
          </div>
          <div className="flex min-w-0 flex-col items-start gap-1.5">
            <Button size="sm" variant="outline" leftIcon={<ImagePlus />} loading={busy !== null} onClick={picker.open}>
              Change logo
            </Button>
            {logo.file && (
              <Button size="sm" variant="ghost" leftIcon={<Undo2 />} onClick={() => change({ file: null, size: null, name: true })}>
                SkillSphere logo
              </Button>
            )}
          </div>
        </div>
        <label className="block text-sm font-medium text-navy-700">
          <span className="flex justify-between">
            Size <span className="tabular-nums text-navy-500">{logo.size ?? own.size}</span>
          </span>
          <input type="range" min={20} max={160} step={2} value={logo.size ?? own.size} onChange={(e) => change({ size: Number(e.target.value) })} className="mt-1.5 w-full accent-navy-900" />
        </label>
        <Toggle
          label="Place of the logo"
          value={logo.align ?? own.align}
          onChange={(align) => change({ align: align as "left" | "center" | "right" })}
          options={[
            { value: "left", label: "Left" },
            { value: "center", label: "Centre" },
            { value: "right", label: "Right" },
          ]}
          className="[&_button]:px-1"
        />
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-navy-700">
          <input type="checkbox" checked={logo.name} onChange={(e) => change({ name: e.target.checked })} className="h-4 w-4 accent-navy-900" />
          Show the name “SkillSphere” with it
        </label>
        <Button size="sm" variant="secondary" className="w-full" loading={action.busy === "logo"} onClick={() => void everywhere()}>
          Use this logo in every email
        </Button>
      </CardBody>
    </Card>
  );
}

export function PdfCard({ form, slow, error, set }: { form: EmailForm; slow: boolean; error?: string; set: (patch: Partial<EmailForm>) => void }) {
  const { attachments } = form;
  const { busy, upload } = useUpload();
  const free = MAX_PDFS - attachments.length;
  const picker = useFilePicker("application/pdf", true, "Choose PDF files", async (files) => {
    const added = await upload(files.slice(0, free), "pdf");
    if (added.length) set({ attachments: [...attachments, ...added] });
  });
  return (
    <Card className="no-hover">
      <CardHeader title="PDF files" subtitle={`Sent with the email. Up to ${MAX_PDFS}, 5 MB each.`} />
      <CardBody className="space-y-2.5" data-invalid={!!error || undefined}>
        {picker.element}
        {attachments.length > 0 && (
          <ul className="space-y-1.5">
            {attachments.map((a) => (
              <li key={a.id} className="flex items-center gap-2.5 rounded-xl bg-surface py-1.5 pl-3 pr-1.5 ring-1 ring-inset ring-navy-100">
                <FileText className="h-4 w-4 shrink-0 text-danger-600" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-navy-800" title={a.name}>
                    {a.name}
                  </span>
                  <span className="block text-xs text-navy-500">{fileSize(a.size)}</span>
                </span>
                <button type="button" aria-label={`Remove ${a.name}`} title="Remove" onClick={() => set({ attachments: attachments.filter((x) => x.id !== a.id) })} className="rounded-lg p-1.5 text-navy-400 hover:bg-navy-100 hover:text-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60">
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        {error && <p className="text-[13px] text-danger-600">{error}</p>}
        {free > 0 && (
          <Button size="sm" variant="outline" leftIcon={<Paperclip />} loading={busy !== null} onClick={picker.open}>
            Attach a PDF
          </Button>
        )}
        {slow && attachments.length > 0 && <p className="rounded-xl bg-warning-50 px-3 py-2 text-[12.5px] leading-snug text-warning-800">People wait for the code in this email. Files make it arrive later.</p>}
      </CardBody>
    </Card>
  );
}
