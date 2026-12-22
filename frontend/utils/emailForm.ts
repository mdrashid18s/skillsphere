import type { EmailFile, EmailForm, EmailInfo, EmailTemplate, EmailTemplateInput, RichDoc, RichNode } from "@/types/email";

/* The email template editor. The same rules as EmailTemplateRequest in the backend. */

export type EmailErrors = Partial<Record<keyof EmailForm, string>>;

export const MAX_PDFS = 5;
const MAX_FILE_MB = 5;
const MAX_TOTAL_MB = 12;
const LENGTH = { heading: 120, body: 10000, note: 3000 };

export const emailToForm = ({ name, design, color, icon, font, logo, subject, heading, body, note, button, attachments }: EmailTemplate): EmailForm => ({ name, design, color, icon, font, logo, subject, heading, body, note, button, attachments });

/** Files are sent as their ids. */
export const formToInput = (f: EmailForm): EmailTemplateInput => ({ ...f, logo: { ...f.logo, file: f.logo.file?.id ?? null }, attachments: f.attachments.map((a) => a.id) });

/** The words of a formatted text, with {placeholders} as they are written. */
export function plainText(node: RichDoc | RichNode | null | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.text ?? "";
  if (node.type === "field") return `{${String(node.attrs?.word)}}`;
  if (node.type === "hardBreak") return "\n";
  return (node.content ?? []).map(plainText).join(node.type === "paragraph" || node.type === "heading" ? "" : "\n");
}

/** Template names, subjects, button words: no < or >, so markup can't be stored; no leading space. */
export const cleanPlainText = (v: string) => v.replace(/[<>]/g, "").replace(/^\s+/, "");

/** The errors minus the fields just changed: typing in a field clears its message. */
export function dropErrors<E extends object>(errors: E, changed: object): E {
  return Object.fromEntries(Object.entries(errors).filter(([k]) => !(k in changed))) as E;
}

const hasImage = (node: RichDoc | RichNode | null): boolean => !!node && (node.type === "image" || (node.content ?? []).some(hasImage));

/** A {word} this email does not know, e.g. a spelling mistake. */
function unknownWord(text: string, email: EmailInfo): string | undefined {
  const known = email.placeholders.map((p) => p.word);
  const wrong = [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]!.trim()).find((w) => !known.includes(w));
  if (wrong === undefined) return undefined;
  return known.length ? `{${wrong}} does not work in this email. Use: {${known.join("}, {")}}.` : `{${wrong}} does not work in this email.`;
}

/** Every problem in the form; empty object = all good. */
export function checkEmail(f: EmailForm, email: EmailInfo): EmailErrors {
  const rich = (key: keyof typeof LENGTH, missing?: string) => {
    const text = plainText(f[key]);
    if (!text.trim() && !hasImage(f[key])) return missing;
    return text.length > LENGTH[key] ? `The text is too long. Use at most ${LENGTH[key].toLocaleString("en-IN")} characters.` : unknownWord(text, email);
  };
  const size = f.attachments.reduce((sum, a) => sum + a.size, f.logo.file?.size ?? 0);
  const found: EmailErrors = {
    name: f.name.trim().length < 2 ? "Please give the template a name." : undefined,
    subject: f.subject.trim() ? unknownWord(f.subject, email) : "Please write the subject.",
    heading: rich("heading", "Please write the heading."),
    body: rich("body", "Please write the message."),
    note: rich("note"),
    button: email.hasButton && !f.button.trim() ? "Please write the words on the button." : undefined,
    attachments: size > MAX_TOTAL_MB * 1024 * 1024 ? `The files are too big to send together. Use at most ${MAX_TOTAL_MB} MB.` : undefined,
  };
  return Object.fromEntries(Object.entries(found).filter(([, v]) => v)) as EmailErrors;
}

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Why a file can't be uploaded. */
export function fileError(file: File, kind: EmailFile["kind"]): string | undefined {
  if (kind === "pdf" ? file.type !== "application/pdf" : !IMAGE_TYPES.includes(file.type)) return kind === "pdf" ? "Use a PDF file." : "Use a JPG, PNG or WebP picture.";
  return file.size > MAX_FILE_MB * 1024 * 1024 ? `The file must be ${MAX_FILE_MB} MB or smaller.` : undefined;
}

export const fileSize = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);

/** What was typed as a link → a full address, or null if it is not one. */
export function cleanLink(typed: string): string | null {
  const v = typed.trim();
  const full = /^(https?:\/\/|mailto:|tel:)/i.test(v) ? v : /^[^\s@/]+@[^\s@/]+\.[a-z]{2,}$/i.test(v) ? `mailto:${v}` : `https://${v}`;
  return full.length <= 500 && /^(https?:\/\/[^\s<>"'.]+\.?[^\s<>"']*|mailto:[^\s<>"']+|tel:[^\s<>"']+)$/i.test(full) && v ? full : null;
}

/** Plain text of an older announcement → the editor's document: an empty line starts a paragraph. */
export function plainToDoc(text: string): RichDoc | null {
  const paragraphs = text.trim().split(/\r?\n\s*\r?\n/).filter(Boolean);
  if (!paragraphs.length) return null;
  return {
    type: "doc",
    content: paragraphs.map((p) => ({
      type: "paragraph",
      content: p.split(/\r?\n/).flatMap((line, i) => [...(i ? [{ type: "hardBreak" }] : []), ...(line ? [{ type: "text", text: line }] : [])]),
    })),
  };
}
