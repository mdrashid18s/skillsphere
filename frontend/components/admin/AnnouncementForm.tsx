"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor } from "@tiptap/react";
import { ArrowLeft, CalendarClock, Eye, FilePen, ImagePlus, Save, Send, X } from "lucide-react";
import {
  ANNOUNCEMENT_IMAGE_MAX_MB,
  ANNOUNCEMENT_IMAGE_TYPES,
  adminAnnouncementService,
  type AdminAnnouncement,
  type AnnouncementAudience,
  type AnnouncementAudiences,
  type AnnouncementInput,
  type AnnouncementPriority,
} from "@/services/announcement.service";
import { useToast } from "@/contexts/ToastContext";
import { useSite } from "@/contexts/SiteContext";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button, ButtonLink } from "@/components/common/Button";
import { SelectMenu } from "@/components/common/SelectMenu";
import { Modal } from "@/components/common/Modal";
import { ANNOUNCEMENT_EDGE, AnnouncementArticle, type ShownAnnouncement } from "@/components/announcements/AnnouncementParts";
import { announcementTextVars } from "@/components/announcements/AnnouncementText";
import { emailExtensions } from "@/components/admin/email/extensions";
import { Toolbar } from "@/components/admin/email/Toolbar";
import { ApiError } from "@/types/api";
import type { RichDoc } from "@/types/email";
import { cn } from "@/utils/cn";
import { plainText, plainToDoc } from "@/utils/emailForm";

const input = "h-10 w-full rounded-xl border border-navy-200 bg-white px-3 text-sm outline-none focus:border-navy-400";
const label = "mb-1.5 block text-sm font-medium text-navy-700";
/** The longest message, in characters of plain text (as AnnouncementRequest checks). */
const MESSAGE_MAX = 5000;
/** The second dropdown's "everyone on this side" choice. */
const ALL = "";

/** ISO → the value a datetime-local input shows (local time). */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

const pad = (n: number) => String(n).padStart(2, "0");
/** A date as a date input holds it (YYYY-MM-DD, local). */
const dateValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** The publish date of a scheduled one, when it is still ahead (a past date can't be chosen again). */
const toPublishDate = (iso: string | null) => (iso && new Date(iso).getTime() > Date.now() ? dateValue(new Date(iso)) : "");
/** Publish date → what the API gets: empty or today = out now (null); a later day = that day from 00:00 local time. */
const fromPublishDate = (v: string, today: string) => (v && v > today ? new Date(`${v}T00:00`).toISOString() : null);

const FieldError = ({ text }: { text?: string }) => (text ? <p className="mt-1 text-xs text-danger-600">{text}</p> : null);

/**
 * Announcements → New / Edit, as a full page. "Send to" picks School or Entrance first; the second
 * dropdown then lists the classes (School) or the exams (Entrance), with "All …" for the whole side.
 */
export function AnnouncementForm({ audiences, initial }: { audiences: AnnouncementAudiences; initial?: AdminAnnouncement }) {
  const router = useRouter();
  const toast = useToast();
  const { href } = useSite();
  const editing = !!initial;

  const [title, setTitle] = useState(initial?.title ?? "");
  // The message: formatted (the editor's document). An older announcement has plain text only.
  const [body, setBody] = useState<RichDoc | null>(() => initial?.body ?? plainToDoc(initial?.content ?? ""));
  const [priority, setPriority] = useState<AnnouncementPriority>(initial?.priority ?? "normal");
  // New ones start with nothing chosen, so School / Entrance is always a deliberate choice.
  const [audience, setAudience] = useState<AnnouncementAudience | "">(initial?.audience ?? "");
  const [classId, setClassId] = useState(initial?.classId ?? ALL);
  const [examId, setExamId] = useState(initial?.examId ?? ALL);
  const [publishAt, setPublishAt] = useState(initial?.state === "scheduled" || initial?.state === "draft" ? toPublishDate(initial.publishedAt) : "");
  const [expiresAt, setExpiresAt] = useState(toLocalInput(initial?.expiresAt ?? null));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"draft" | "publish" | null>(null);
  // Photo: a newly chosen file (sent after the text is saved), or the saved one unless removed.
  const [photo, setPhoto] = useState<File | null>(null);
  const [dropSaved, setDropSaved] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!photo) return setPreview(null);
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  const shownPhoto = preview ?? (dropSaved ? null : (initial?.imageUrl ?? null));

  // The tools of the email templates, without pictures (the photo has its own box below) and without {names}.
  const message = useEditor({
    extensions: emailExtensions("text", [], [], { media: false }),
    content: body ?? "",
    immediatelyRender: false,
    editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": "Message", id: "an-content" } },
    onUpdate: ({ editor }) => {
      setBody(editor.isEmpty ? null : (editor.getJSON() as RichDoc));
      setErrors(({ content: _c, body: _b, ...rest }) => rest);
    },
  });
  const words = plainText(body).trim();
  const [previewing, setPreviewing] = useState(false);

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    const problem = !ANNOUNCEMENT_IMAGE_TYPES.includes(file.type)
      ? "Use a JPG, PNG, WebP or GIF photo."
      : file.size > ANNOUNCEMENT_IMAGE_MAX_MB * 1024 * 1024
        ? `The photo must be ${ANNOUNCEMENT_IMAGE_MAX_MB} MB or smaller.`
        : undefined;
    setErrors(({ image: _i, ...rest }) => (problem ? { ...rest, image: problem } : rest));
    if (!problem) setPhoto(file);
  };

  const today = dateValue(new Date());
  const later = !!publishAt && publishAt > today;
  const back = href("/announcements");

  const live = editing && initial.state === "live";
  const publishLabel = later ? "Schedule" : live ? "Save changes" : "Publish";
  const publishIcon = later ? <CalendarClock className="h-4 w-4" /> : live ? <Save className="h-4 w-4" /> : <Send className="h-4 w-4" />;

  // The preview is the student's own page, drawn from what is in the form now.
  const hasTitle = title.trim().length > 0;
  const previewItem: ShownAnnouncement = {
    title: hasTitle ? title.trim() : "Your title",
    content: "Your message shows here.",
    body: words ? body : null,
    priority,
    publishedAt: later ? new Date(`${publishAt}T00:00`).toISOString() : live ? (initial?.publishedAt ?? null) : new Date().toISOString(),
    expiresAt: fromLocalInput(expiresAt),
    imageUrl: shownPhoto,
  };

  const options = (list: AnnouncementAudiences["classes"], all: string) => [
    { value: ALL, label: all },
    ...list.map((o) => ({ value: o.id, label: o.name, hint: o.isActive ? undefined : "Hidden" })),
  ];

  const save = async (action: AnnouncementInput["action"]) => {
    const er: Record<string, string> = {};
    if (title.trim().length < 3) er.title = "Give it a title (at least 3 characters).";
    if (words.length < 3) er.content = "Write the announcement (at least 3 characters).";
    else if (words.length > MESSAGE_MAX) er.content = `Keep it under ${MESSAGE_MAX.toLocaleString("en-IN")} characters.`;
    if (!audience) er.audience = "Choose School or Entrance.";
    if (publishAt && publishAt < today) er.publishAt = "Choose today or a later date.";
    if (expiresAt) {
      const exp = new Date(expiresAt).getTime();
      if (exp <= Date.now()) er.expiresAt = "The expiry must be in the future.";
      else if (later && exp <= new Date(`${publishAt}T00:00`).getTime()) er.expiresAt = "The expiry must be after the publish date.";
    }
    setErrors(er);
    if (Object.keys(er).length || !audience) return;

    setBusy(action);
    // A new announcement with a photo is saved as a draft first and published once the photo is on,
    // so students never see it without its photo.
    const publishAfterPhoto = !initial && !!photo && action === "publish";
    try {
      let saved = await adminAnnouncementService.save(
        {
          title: title.trim(),
          content: words,
          body: body!, // checked above: there are words
          priority,
          audience,
          classId: audience === "class" ? classId || null : null,
          examId: audience === "entrance" ? examId || null : null,
          action: publishAfterPhoto ? "draft" : action,
          publishAt: fromPublishDate(publishAt, today),
          expiresAt: fromLocalInput(expiresAt),
        },
        initial?.id,
      );
      try {
        if (photo) saved = await adminAnnouncementService.uploadImage(saved.id, photo);
        else if (dropSaved && initial?.imageUrl) saved = await adminAnnouncementService.removeImage(saved.id);
      } catch (e) {
        // The text is saved; send them to its edit page to try the photo again.
        toast.error(publishAfterPhoto ? "Saved as draft: the photo didn't upload" : "Saved, but the photo didn't upload", e instanceof Error ? e.message : undefined);
        router.push(href(`/announcements/${saved.id}/edit`));
        return;
      }
      if (publishAfterPhoto) saved = await adminAnnouncementService.publish(saved.id);
      toast.success(action === "draft" ? "Saved as draft" : saved.state === "scheduled" ? "Announcement scheduled" : "Announcement published");
      router.push(back);
    } catch (e) {
      // A problem with the formatted message is shown under the message.
      if (e instanceof ApiError && Object.keys(e.errors).length) setErrors(Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k.startsWith("body") ? "content" : k, v[0]])));
      else toast.error("Couldn't save the announcement", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(null);
    }
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save("publish");
      }}
    >
      <PageHeader
        title={editing ? "Edit announcement" : "New announcement"}
        description={editing ? "Change and save." : "Write and send."}
        action={
          <ButtonLink href={back} variant="outline" leftIcon={<ArrowLeft />}>
            Back
          </ButtonLink>
        }
      />

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
        {/* The message */}
        <Card className="min-w-0 lg:col-span-2">
          <CardHeader title="Message" subtitle="What students read." />
          <CardBody className="space-y-4">
            <div>
              <label className={label} htmlFor="an-title">Title</label>
              <input id="an-title" value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Mock test on Sunday" className={cn(input, errors.title && "border-danger-500")} />
              <FieldError text={errors.title} />
            </div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-sm font-medium text-navy-700" htmlFor="an-content" onClick={() => message?.commands.focus()}>
                  Message
                </label>
                <span className={cn("text-xs tabular-nums", words.length > MESSAGE_MAX ? "font-semibold text-danger-600" : "text-navy-400")}>
                  {words.length.toLocaleString("en-IN")}/{MESSAGE_MAX.toLocaleString("en-IN")}
                </span>
              </div>
              {/* overflow-clip, not -hidden: the tools stay on top (under the site's header) while a long message scrolls. */}
              <div className={cn("rich-box overflow-clip rounded-xl border bg-white transition-colors", errors.content ? "border-danger-500" : "border-navy-200 focus-within:border-navy-400")}>
                <div className="sticky top-14 z-20 border-b border-navy-100 bg-white sm:top-[60px]">{message && <Toolbar editor={message} simple={false} baseSize={15} />}</div>
                <div className="relative">
                  {(!message || message.isEmpty) && (
                    <p className="pointer-events-none absolute left-4 top-3.5 text-[15px] text-navy-400" aria-hidden>
                      What should students know?
                    </p>
                  )}
                  {message ? <EditorContent editor={message} className="email-doc" style={announcementTextVars(15)} /> : <div className="h-[240px]" />}
                </div>
              </div>
              <FieldError text={errors.content} />
            </div>
            <div>
              <span className={label}>
                Photo <span className="font-normal text-navy-400">(optional)</span>
              </span>
              <input
                ref={fileInput}
                type="file"
                accept={ANNOUNCEMENT_IMAGE_TYPES.join(",")}
                className="sr-only"
                aria-label="Choose a photo"
                onChange={(e) => {
                  pickPhoto(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              {shownPhoto ? (
                <div className="overflow-hidden rounded-xl border border-navy-200">
                  {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded photo (blob: preview or the API's storage) */}
                  <img src={shownPhoto} alt="Announcement photo" className="max-h-72 w-full bg-surface object-contain" />
                  <div className="flex items-center justify-between gap-2 border-t border-navy-100 px-3 py-2">
                    <span className="min-w-0 truncate text-xs text-navy-500">{photo ? photo.name : "Saved photo"}</span>
                    <span className="flex shrink-0 gap-1.5">
                      <Button type="button" size="sm" variant="outline" leftIcon={<ImagePlus className="h-4 w-4" />} onClick={() => fileInput.current?.click()} disabled={!!busy}>
                        Change
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="text-danger-600"
                        leftIcon={<X className="h-4 w-4" />}
                        disabled={!!busy}
                        onClick={() => {
                          setPhoto(null);
                          setDropSaved(true);
                        }}
                      >
                        Remove
                      </Button>
                    </span>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  className={cn(
                    "flex w-full flex-col items-center gap-1 rounded-xl border border-dashed px-4 py-5 text-center transition hover:border-navy-400 hover:bg-surface",
                    errors.image ? "border-danger-500" : "border-navy-200",
                  )}
                >
                  <ImagePlus className="h-5 w-5 text-navy-400" />
                  <span className="text-sm font-semibold text-navy-800">Add a photo</span>
                  <span className="text-xs text-navy-400">JPG, PNG, WebP or GIF · up to {ANNOUNCEMENT_IMAGE_MAX_MB} MB</span>
                </button>
              )}
              <FieldError text={errors.image} />
            </div>
          </CardBody>
        </Card>

        <div className="min-w-0 space-y-4 sm:space-y-6">
          {/* Who gets it */}
          <Card>
            <CardHeader title="Send to" subtitle="Who sees it." />
            <CardBody className="space-y-4">
              <div>
                <span className={label}>School or Entrance</span>
                <SelectMenu
                  ariaLabel="School or Entrance"
                  value={audience}
                  onChange={(v) => {
                    setAudience(v as AnnouncementAudience | "");
                    setErrors(({ audience: _a, classId: _c, examId: _e, ...rest }) => rest);
                  }}
                  className={cn("w-full", errors.audience && "rounded-xl ring-1 ring-danger-500")}
                  options={[
                    ...(audience === "" ? [{ value: "", label: "Choose…" }] : []),
                    { value: "class", label: "School" },
                    { value: "entrance", label: "Entrance" },
                    { value: "all", label: "All students", hint: "Both" },
                  ]}
                />
                <FieldError text={errors.audience} />
              </div>

              {audience === "class" && (
                <div>
                  <span className={label}>Class</span>
                  <SelectMenu ariaLabel="Class" value={classId} onChange={setClassId} className="w-full" options={options(audiences.classes, "All classes")} />
                  <FieldError text={errors.classId} />
                </div>
              )}
              {audience === "entrance" && (
                <div>
                  <span className={label}>Exam</span>
                  <SelectMenu ariaLabel="Exam" value={examId} onChange={setExamId} className="w-full" options={options(audiences.exams, "All exams")} />
                  <FieldError text={errors.examId} />
                </div>
              )}
            </CardBody>
          </Card>

          {/* How loud */}
          <Card>
            <CardHeader title="Priority" />
            <CardBody>
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Priority">
                {(["normal", "important", "urgent"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="radio"
                    aria-checked={priority === p}
                    onClick={() => setPriority(p)}
                    className={cn(
                      "h-10 min-w-0 truncate rounded-xl px-1 text-sm font-semibold ring-1 ring-inset transition",
                      priority === p
                        ? p === "urgent"
                          ? "bg-danger-600 text-white ring-danger-600"
                          : p === "important"
                            ? "bg-warning-500 text-white ring-warning-500"
                            : "bg-navy-900 text-white ring-navy-900"
                        : "bg-white text-navy-700 ring-navy-200 hover:ring-navy-400",
                    )}
                  >
                    {p === "normal" ? "Normal" : p === "important" ? "Important" : "Urgent"}
                  </button>
                ))}
              </div>
            </CardBody>
          </Card>

          {/* When */}
          <Card>
            <CardHeader title="Schedule" subtitle="Optional." />
            <CardBody className="space-y-4">
              <div>
                <label className={label} htmlFor="an-publish">Publish on <span className="font-normal text-navy-400">(empty = now)</span></label>
                <input
                  id="an-publish"
                  type="date"
                  min={today}
                  value={publishAt}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPublishAt(v);
                    setErrors(({ publishAt: _p, ...rest }) => (v && v < today ? { ...rest, publishAt: "Choose today or a later date." } : rest));
                  }}
                  className={cn(input, errors.publishAt && "border-danger-500")}
                />
                <FieldError text={errors.publishAt} />
              </div>
              <div>
                <label className={label} htmlFor="an-expires">Expires at <span className="font-normal text-navy-400">(optional)</span></label>
                <input id="an-expires" type="datetime-local" min={`${today}T00:00`} value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} className={cn(input, errors.expiresAt && "border-danger-500")} />
                <FieldError text={errors.expiresAt} />
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Phones: two buttons a row (Cancel · Save draft, then Preview · Publish); bigger screens: one row on the right. */}
      <div className="sticky bottom-0 z-10 mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-navy-100 bg-white/95 p-2.5 shadow-card backdrop-blur sm:mt-6 sm:flex sm:justify-end sm:p-4 [&>*]:min-w-0 max-sm:[&>*]:px-2">
        <ButtonLink href={back} variant="outline" className={cn(busy && "pointer-events-none opacity-50")}>
          Cancel
        </ButtonLink>
        <Button type="button" variant="outline" leftIcon={<FilePen className="h-4 w-4" />} loading={busy === "draft"} disabled={!!busy} onClick={() => void save("draft")}>
          Save draft
        </Button>
        <Button type="button" variant="outline" leftIcon={<Eye className="h-4 w-4" />} disabled={!!busy} onClick={() => setPreviewing(true)}>
          Preview
        </Button>
        <Button type="submit" leftIcon={publishIcon} loading={busy === "publish"} disabled={!!busy}>
          {publishLabel}
        </Button>
      </div>

      <Modal
        open={previewing}
        onClose={() => setPreviewing(false)}
        size="lg"
        title="Preview"
        description="How students will see it."
        footer={
          <>
            <Button variant="outline" onClick={() => setPreviewing(false)}>
              Keep editing
            </Button>
            <Button
              leftIcon={publishIcon}
              disabled={!!busy}
              onClick={() => {
                setPreviewing(false);
                void save("publish");
              }}
            >
              {publishLabel}
            </Button>
          </>
        }
      >
        {(!hasTitle || !words) && (
          <p className="mb-3 rounded-lg bg-navy-50 px-3 py-2 text-[13px] text-navy-600">{!hasTitle && !words ? "The title and message are still empty." : !hasTitle ? "The title is still empty." : "The message is still empty."}</p>
        )}
        <div className={cn("overflow-hidden rounded-2xl border border-t-4 border-navy-100 bg-white", ANNOUNCEMENT_EDGE[priority])}>
          <AnnouncementArticle item={previewItem} />
        </div>
      </Modal>
    </form>
  );
}
