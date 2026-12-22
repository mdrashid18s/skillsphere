"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useEditor, type Editor } from "@tiptap/react";
import { ArrowLeft, Eye, Mail, PencilLine, Send } from "lucide-react";
import { Button, ButtonLink } from "@/components/common/Button";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { Field } from "@/components/common/Input";
import { SelectMenu } from "@/components/common/SelectMenu";
import { Toggle } from "@/components/common/Toggle";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { useSite } from "@/contexts/SiteContext";
import { useToast } from "@/contexts/ToastContext";
import { useAction } from "@/hooks/useAction";
import { useAsync } from "@/hooks/useAsync";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { emailService } from "@/services/email.service";
import type { EmailForm, EmailInfo, EmailSettings, EmailTemplate, EmailTemplateInput, RichDoc } from "@/types/email";
import { ApiError } from "@/types/api";
import { cn } from "@/utils/cn";
import { checkEmail, cleanPlainText, dropErrors, emailToForm, formToInput, IMAGE_TYPES, type EmailErrors } from "@/utils/emailForm";
import { EmailFrame } from "./EmailFrame";
import { ColorPicker, IconPicker } from "./email/LookPickers";
import { EmailPage, type Region } from "./email/EmailPage";
import { emailExtensions } from "./email/extensions";
import { LogoCard, PdfCard, useFilePicker, useUpload } from "./email/Files";
import { Toolbar } from "./email/Toolbar";

const SUBJECT_MAX = 150;
const REGIONS: Record<Region, { label: string; size: number }> = { heading: { label: "Heading", size: 30 }, body: { label: "Message", size: 16 }, note: { label: "Small text at the end", size: 13.5 } };

/** Change a template (`id`), or add one for an email (`emailKey`). */
export function EmailEditor({ id, emailKey }: { id?: string; emailKey?: string }) {
  const { href } = useSite();
  const { data, error, loading, reload } = useAsync(async () => {
    const [settings, template] = await Promise.all([emailService.emails(), id ? emailService.template(id) : null]);
    return { settings, template };
  }, [id]);

  if (error)
    return error.status === 404 ? (
      <EmptyState icon={<Mail className="h-5 w-5" />} title="Template not found" description="It may be deleted." action={<ButtonLink href={href("/emails")}>All templates</ButtonLink>} />
    ) : (
      <ErrorState message={error.message} onRetry={reload} />
    );
  if (loading || !data) return <CardSkeleton label="Loading email templates…" lines={10} />;
  const email = data.settings.emails.find((e) => e.key === (data.template?.email ?? emailKey)) ?? data.settings.emails[0]!;
  return <Writer template={data.template} email={email} settings={data.settings} />;
}

/** One formatted text. `onFiles` gets pictures that are pasted or dropped. */
function useRegion(key: Region, start: RichDoc | null, email: EmailInfo, settings: EmailSettings, on: { change: (doc: RichDoc) => void; focus: () => void; files?: (files: File[]) => void }) {
  const latest = useRef(on);
  useEffect(() => {
    latest.current = on;
  });
  const take = (data: DataTransfer | null) => {
    const files = [...(data?.files ?? [])].filter((f) => IMAGE_TYPES.includes(f.type));
    // Word puts a picture of the text next to the text itself: then the text is what was meant.
    if (!files.length || data?.getData("text/html") || !latest.current.files) return false;
    latest.current.files(files);
    return true;
  };
  return useEditor({
    extensions: emailExtensions(
      key === "heading" ? "line" : "text",
      settings.fonts,
      email.placeholders.map((p) => p.word),
    ),
    content: start ?? "",
    immediatelyRender: false,
    editorProps: {
      attributes: { role: "textbox", "aria-multiline": key === "heading" ? "false" : "true", "aria-label": REGIONS[key].label },
      handlePaste: (_view, e) => take(e.clipboardData),
      handleDrop: (_view, e, _slice, moved) => !moved && take((e as DragEvent).dataTransfer),
    },
    onUpdate: ({ editor }) => latest.current.change(editor.getJSON() as RichDoc),
    onFocus: () => latest.current.focus(),
  });
}

function Writer({ template, email, settings }: { template: EmailTemplate | null; email: EmailInfo; settings: EmailSettings }) {
  const router = useRouter();
  const toast = useToast();
  const { href } = useSite();
  const { busy, run } = useAction();
  const root = useRef<HTMLFormElement>(null);
  const [start] = useState<EmailForm>(() => (template ? emailToForm(template) : { ...emailToForm(email.starter), name: "" }));
  const [f, setF] = useState(start);
  const [errors, setErrors] = useState<EmailErrors>({});
  const [saving, setSaving] = useState<"save" | "use" | null>(null);
  const [view, setView] = useState("write");
  const dirty = f !== start;
  const back = href(`/emails?email=${email.key}`);

  useUnsavedChanges(dirty && !saving);

  const set = (patch: Partial<EmailForm>) => {
    setF((x) => ({ ...x, ...patch }));
    setErrors((x) => dropErrors(x, patch));
  };
  const leave = (key: keyof EmailForm) => () => setErrors((x) => ({ ...x, [key]: checkEmail(f, email)[key] }));

  /* ---------------------------------------------------------------- the three texts and the tools */
  const [active, setActive] = useState<Region>("body");
  const last = useRef<Region | "subject">("body");
  const subject = useRef<HTMLInputElement>(null);
  const focus = (key: Region) => () => {
    last.current = key;
    setActive(key);
  };
  const images = useUpload();
  const addImages = async (key: "body" | "note", files: File[]) => {
    const editor = editors[key];
    for (const file of await images.upload(files, "image")) {
      editor?.chain().focus().insertContent({ type: "image", attrs: { file: file.id, src: file.url, width: Math.max(25, Math.min(100, Math.round(((file.width ?? 1040) / 1040) * 100))) } }).run();
    }
  };
  const heading = useRegion("heading", start.heading, email, settings, { change: (doc) => set({ heading: doc }), focus: focus("heading") });
  const body = useRegion("body", start.body, email, settings, { change: (doc) => set({ body: doc }), focus: focus("body"), files: (files) => void addImages("body", files) });
  const note = useRegion("note", start.note, email, settings, { change: (doc) => set({ note: doc }), focus: focus("note"), files: (files) => void addImages("note", files) });
  const editors: Record<Region, Editor | null> = { heading, body, note };
  const picker = useFilePicker(IMAGE_TYPES.join(","), true, "Choose a picture", (files) => void addImages(active === "note" ? "note" : "body", files));

  /** A {word} goes where the cursor was, also in the subject. */
  const insertWord = (word: string) => {
    if (last.current !== "subject") return void editors[last.current]?.chain().focus().insertContent({ type: "field", attrs: { word } }).run();
    const el = subject.current!;
    const from = el.selectionStart ?? f.subject.length;
    const next = `${f.subject.slice(0, from)}{${word}}${f.subject.slice(el.selectionEnd ?? from)}`;
    if (next.length > SUBJECT_MAX) return void toast.warning("There is no room for it", "Make the subject shorter first.");
    set({ subject: next });
    const cursor = from + word.length + 2;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(cursor, cursor);
    });
  };

  /* ---------------------------------------------------------------- save, test */
  const showErrors = (found: EmailErrors) => {
    setErrors(found);
    setView("write");
    toast.error("Check the highlighted fields");
    setTimeout(() => {
      const first = root.current?.querySelector<HTMLElement>("[aria-invalid=true],[data-invalid=true]");
      first?.scrollIntoView({ block: "center", behavior: "smooth" });
      (first?.querySelector<HTMLElement>("[contenteditable=true]") ?? first)?.focus({ preventScroll: true });
    }, 50);
  };
  const save = async (andUse: boolean) => {
    const found = checkEmail(f, email);
    if (Object.keys(found).length) return showErrors(found);
    setSaving(andUse ? "use" : "save");
    let saved: EmailTemplate;
    try {
      saved = template ? await emailService.save(template.id, formToInput(f)) : await emailService.add(email.key, formToInput(f));
    } catch (err) {
      setSaving(null);
      const fields = err instanceof ApiError ? Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k.split(".")[0], v[0]])) : {};
      if (Object.keys(fields).some((k) => k in f)) showErrors(fields as EmailErrors);
      else toast.error("Couldn't save the template", err instanceof Error ? err.message : undefined);
      return;
    }
    // The template is safe now; not being able to choose it must not look like lost work.
    try {
      if (andUse) saved = await emailService.use(saved.id);
      toast.success(saved.active ? "Saved and in use" : "Template saved", saved.active ? "The next email is sent with it." : "Press “Use this” when you want to send it.");
    } catch (err) {
      toast.error("The template is saved, but not in use yet", err instanceof Error ? err.message : undefined);
    }
    router.push(back);
  };
  const { name: _name, ...look } = formToInput(f);
  /** Is there something to draw or send? The name is not needed for that. */
  const ready = () => {
    const { name: _n, ...problems } = checkEmail(f, email);
    if (!Object.keys(problems).length) return true;
    showErrors(problems);
    return false;
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save(!template?.active);
  };

  const font = settings.fonts.find((x) => x.key === f.font) ?? settings.fonts[0]!;
  const current = editors[active];

  return (
    <form ref={root} onSubmit={submit} noValidate>
      <PageHeader
        title={template ? template.name : "Add a template"}
        description={email.label}
        action={
          <ButtonLink href={back} variant="outline" size="sm" leftIcon={<ArrowLeft />}>
            Back
          </ButtonLink>
        }
      />
      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_290px]">
        <Card className="no-hover min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 sm:px-5">
            <Toggle
              label="View"
              value={view}
              onChange={(v) => (v === "write" || ready()) && setView(v)}
              className="max-[379px]:w-full"
              options={[
                { value: "write", label: "Write" },
                { value: "preview", label: "Preview" },
              ]}
            />
            <Button size="sm" variant="outline" className="max-[379px]:w-full" leftIcon={<Send />} loading={busy === "test"} onClick={() => ready() && void run("test", () => emailService.test(email.key, look), "Test email sent", "Look in your own inbox, and in spam.")}>
              Send me a test
            </Button>
          </div>
          {view === "preview" && <Preview emailKey={email.key} look={look} />}
          {/* Hidden, not removed: Undo still works after a look at the preview. */}
          <div className={cn(view !== "write" && "hidden")}>
            <div className="px-3 pb-3 sm:px-5">
              <Field ref={subject} label="Subject" maxLength={SUBJECT_MAX} value={f.subject} onChange={(e) => set({ subject: cleanPlainText(e.target.value) })} onFocus={() => (last.current = "subject")} onBlur={leave("subject")} error={errors.subject} />
            </div>
            <div className="sticky top-14 z-20 border-y sm:top-[60px] border-navy-100 bg-white shadow-[0_4px_8px_-6px_rgba(16,24,40,0.18)]">
              {picker.element}
              {current && <Toolbar key={active} editor={current} simple={active === "heading"} fonts={settings.fonts} words={email.placeholders} baseSize={REGIONS[active].size} onImage={picker.open} onWord={insertWord} />}
              {images.busy && (
                <p role="status" className="border-t border-navy-100 px-3 py-1 text-[12.5px] text-navy-600">
                  Adding the picture…
                </p>
              )}
            </div>
            <div className="overflow-hidden rounded-b-2xl">{heading && body && note ? <EmailPage form={f} email={email} font={font.css} editors={{ heading, body, note }} errors={errors} /> : <div className="h-[600px]" />}</div>
          </div>
        </Card>
        <div className="min-w-0 space-y-3 sm:space-y-4">
          <Card className="no-hover">
            <CardHeader title="Look" />
            <CardBody className="space-y-3.5">
              <Field label="Template name (only you see it)" maxLength={60} placeholder="e.g. Exam season" value={f.name} onChange={(e) => set({ name: cleanPlainText(e.target.value) })} onBlur={() => f.name && leave("name")()} error={errors.name} />
              <div>
                <Caption>Design</Caption>
                <Toggle label="Design" value={f.design} onChange={(design) => set({ design })} options={settings.designs.map((d) => ({ value: d.key, label: d.label }))} className="[&_button]:px-1" />
              </div>
              <div>
                <Caption>Colour</Caption>
                <ColorPicker value={f.color} colors={settings.colors} onPick={(color) => set({ color })} />
              </div>
              <div>
                <Caption>Icon</Caption>
                <IconPicker value={f.icon} icons={settings.icons} color={f.color} onPick={(icon) => set({ icon })} />
              </div>
              <div>
                <Caption>Font of the whole email</Caption>
                <SelectMenu ariaLabel="Font of the whole email" className="w-full" value={font.key} options={settings.fonts.map((x) => ({ value: x.key, label: x.label }))} onChange={(key) => set({ font: key })} />
              </div>
              {email.hasButton && <Field label="Words on the button" maxLength={40} value={f.button} onChange={(e) => set({ button: cleanPlainText(e.target.value).replace(/[{}]/g, "") })} onBlur={leave("button")} error={errors.button} />}
            </CardBody>
          </Card>
          <LogoCard form={f} set={set} />
          <PdfCard form={f} slow={email.hasCode} error={errors.attachments} set={set} />
        </div>
      </div>
      <div className="sticky bottom-2 z-20 mt-3 flex items-center gap-2 rounded-2xl border border-navy-100 bg-white/95 p-2.5 shadow-soft backdrop-blur sm:mt-4">
        {template?.active ? (
          <Button type="submit" className="max-sm:flex-1" loading={saving !== null}>
            Save
          </Button>
        ) : (
          <>
            <Button type="submit" className="max-sm:flex-1 max-sm:px-2" loading={saving === "use"} disabled={saving !== null}>
              Save and use
            </Button>
            <Button variant="outline" className="max-sm:flex-1 max-sm:px-2" loading={saving === "save"} disabled={saving !== null} onClick={() => void save(false)}>
              Save for later
            </Button>
          </>
        )}
        {dirty && (
          <p className="hidden items-center gap-1.5 pl-2 text-[13px] text-navy-500 sm:flex">
            <PencilLine className="h-3.5 w-3.5" aria-hidden /> Not saved yet
          </p>
        )}
      </div>
    </form>
  );
}

const Caption = ({ children }: { children: string }) => (
  <p className="mb-1.5 text-sm font-medium text-navy-700" aria-hidden>
    {children}
  </p>
);

/** The finished email from the server, with examples for the names and numbers. */
function Preview({ emailKey, look }: { emailKey: string; look: Omit<EmailTemplateInput, "name"> }) {
  const [screen, setScreen] = useState("computer");
  const drawn = JSON.stringify(look);
  const { data, error, reload } = useAsync(() => emailService.preview(emailKey, JSON.parse(drawn) as typeof look), [emailKey, drawn]);
  if (error)
    return (
      <div className="px-3 pb-3 sm:px-5">
        <ErrorState message={error.message} onRetry={reload} />
      </div>
    );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3 sm:px-5">
        <p className="min-w-0 flex-1 basis-52 break-words text-[13.5px] text-navy-800">
          <span className="text-navy-500">Subject: </span>
          <strong className="font-semibold">{data?.subject ?? "…"}</strong>
        </p>
        <Toggle
          label="Screen"
          value={screen}
          onChange={setScreen}
          className="hidden sm:flex"
          options={[
            { value: "computer", label: "Computer" },
            { value: "phone", label: "Phone" },
          ]}
        />
      </div>
      <div className="overflow-hidden rounded-b-2xl border-t border-navy-100 bg-navy-50">
        {data ? (
          <EmailFrame html={data.html} title="Preview of the email" className={cn("mx-auto w-full", screen === "phone" && "max-w-[390px]")} />
        ) : (
          <div className="grid h-[70vh] place-items-center text-navy-300">
            <Eye className="h-8 w-8 animate-pulse" aria-hidden />
          </div>
        )}
      </div>
    </>
  );
}
