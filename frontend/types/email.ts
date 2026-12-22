/*
 * The email templates (Settings → Email Templates) and the formatted texts they share with announcements.
 * Ids come from the API as tokens (strings). A picture inside a text keeps the id it was given: the token of a
 * new upload, or the plain number of one saved earlier. The backend reads both.
 */

/** A formatted text: the document of the editor (TipTap). The backend keeps only the parts it knows. */
export interface RichNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  text?: string;
}
export interface RichDoc {
  type: "doc";
  content?: RichNode[];
}

/** An uploaded picture or PDF. A PDF has no address. */
export interface EmailFile {
  id: string;
  kind: "image" | "pdf";
  name: string;
  size: number;
  width: number | null;
  height: number | null;
  url: string | null;
}

/** Without a file it is the SkillSphere logo. Size (height) and align null: as the design has it. */
export interface EmailLogo<F> {
  file: F | null;
  size: number | null;
  align: "left" | "center" | "right" | null;
  /** Show the name "SkillSphere" with it. */
  name: boolean;
}

/** What the editor works with. */
export interface EmailForm {
  name: string;
  design: string;
  /** "#RRGGBB", any colour. */
  color: string;
  /** Above the heading; null: none. */
  icon: string | null;
  font: string;
  logo: EmailLogo<EmailFile>;
  subject: string;
  heading: RichDoc;
  body: RichDoc;
  /** Small text at the end. */
  note: RichDoc | null;
  /** Empty for an email without a button. */
  button: string;
  attachments: EmailFile[];
}

/** What is sent: files as their ids. */
export type EmailTemplateInput = Omit<EmailForm, "logo" | "attachments"> & { logo: EmailLogo<string>; attachments: string[] };

export interface EmailTemplate extends EmailForm {
  id: string;
  /** The email it is for. */
  email: string;
  /** The one that is sent. */
  active: boolean;
}

/** With the finished email, filled with examples. */
export interface EmailTemplateCard extends EmailTemplate {
  html: string;
}

export type EmailReader = "student" | "parent" | "owner";

export interface EmailInfo {
  key: string;
  label: string;
  when: string;
  to: EmailReader;
  /** An example of what the system puts in by itself. */
  code: string | null;
  details: { label: string; value: string }[];
  hasCode: boolean;
  hasButton: boolean;
  placeholders: { word: string; label: string }[];
  /** The template in use. */
  inUse: { name: string; color: string; icon: string | null } | null;
  /** What a new template starts with. */
  starter: EmailTemplate;
}

export interface EmailFont {
  key: string;
  label: string;
  css: string;
}

export interface EmailSettings {
  emails: EmailInfo[];
  designs: { key: string; label: string }[];
  colors: { hex: string; label: string }[];
  icons: { key: string; label: string }[];
  fonts: EmailFont[];
}
