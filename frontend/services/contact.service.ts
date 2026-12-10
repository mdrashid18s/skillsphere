import { http } from "./http";

export type ContactTopic = "general" | "payment" | "technical" | "content" | "other";
export type ContactStatus = "new" | "replied" | "closed";

export const CONTACT_TOPICS: { value: ContactTopic; label: string }[] = [
  { value: "general", label: "General question" },
  { value: "payment", label: "Payment or package" },
  { value: "technical", label: "Technical problem" },
  { value: "content", label: "Question or content issue" },
  { value: "other", label: "Other" },
];

/** What the Contact page shows; empty fields are hidden. Set by the super admin. */
export interface ContactDetails {
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  hours: string | null;
}

export interface ContactForm {
  name: string;
  email: string;
  phone?: string;
  topic: ContactTopic;
  message: string;
  /** Honeypot: always empty for real people. */
  website?: string;
  /** Security check: the picture's token and the code the person typed. */
  captchaToken?: string;
  captcha?: string;
}

/** A security-check picture (SVG data URL). Each token can be checked once. */
export interface CaptchaChallenge {
  token: string;
  image: string;
  expiresIn: number;
}

export interface ContactMessageItem {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  topic: ContactTopic;
  message: string;
  status: ContactStatus;
  studentId: string | null;
  createdAt: string;
  repliedAt: string | null;
}

export const contactService = {
  details: (): Promise<ContactDetails> => http.get("/public/contact"),
  /** A logged-in student's message becomes a support ticket (ticketId) in their Messages. */
  send: (form: ContactForm): Promise<{ id: string; ticketId?: string }> => http.post("/public/contact", form),
  captcha: (): Promise<CaptchaChallenge> => http.get("/public/captcha"),
};

export const adminContactService = {
  messages: (status: ContactStatus | "all" = "new", search?: string): Promise<{ counts: Partial<Record<ContactStatus, number>>; items: ContactMessageItem[] }> =>
    http.get("/admin/contact-messages", { query: { status, search: search || undefined } }),
  setStatus: (id: string, status: ContactStatus): Promise<ContactMessageItem> => http.put(`/admin/contact-messages/${id}`, { status }),
  remove: (id: string): Promise<{ deleted: boolean }> => http.delete(`/admin/contact-messages/${id}`),
  details: (): Promise<ContactDetails> => http.get("/admin/contact-details"),
  saveDetails: (d: ContactDetails): Promise<ContactDetails> => http.put("/admin/contact-details", d),
};
