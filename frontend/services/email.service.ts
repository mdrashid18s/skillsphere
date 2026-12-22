import { http } from "./http";
import type { EmailFile, EmailLogo, EmailSettings, EmailTemplate, EmailTemplateCard, EmailTemplateInput } from "@/types/email";

/** Settings → Email Templates: how each email the website sends looks and what it says. */
export const emailService = {
  emails: (): Promise<EmailSettings> => http.get("/admin/emails"),
  templates: (email: string): Promise<EmailTemplateCard[]> => http.get(`/admin/emails/${email}/templates`),
  template: (id: string): Promise<EmailTemplate> => http.get(`/admin/email-templates/${id}`),
  add: (email: string, input: EmailTemplateInput): Promise<EmailTemplate> => http.post(`/admin/emails/${email}/templates`, input),
  save: (id: string, input: EmailTemplateInput): Promise<EmailTemplate> => http.put(`/admin/email-templates/${id}`, input),
  use: (id: string): Promise<EmailTemplate> => http.post(`/admin/email-templates/${id}/use`),
  remove: (id: string): Promise<void> => http.delete(`/admin/email-templates/${id}`),
  upload: (kind: EmailFile["kind"], file: File): Promise<EmailFile> => {
    const form = new FormData();
    form.append("kind", kind);
    form.append("file", file);
    return http.post("/admin/emails/files", form, { timeout: 60000 });
  },
  /** In every template of every email. */
  setLogo: (logo: EmailLogo<string>): Promise<{ changed: number }> => http.put("/admin/emails/logo", logo),
  preview: (email: string, input: Omit<EmailTemplateInput, "name">): Promise<{ subject: string; html: string }> => http.post(`/admin/emails/${email}/preview`, input),
  /** To the signed-in admin's own address. */
  test: (email: string, input: Omit<EmailTemplateInput, "name">): Promise<{ sentTo: string }> => http.post(`/admin/emails/${email}/test`, input, { timeout: 30000 }),
};
