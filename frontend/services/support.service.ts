import { http } from "./http";
import type { ContactTopic } from "./contact.service";

/** open = waiting for the team, answered = the team replied, closed = solved. */
export type TicketStatus = "open" | "answered" | "closed";

export interface TicketMessage {
  id: string;
  body: string;
  fromStaff: boolean;
  /** "Support team" for the team's replies, else the student's name. */
  author: string | null;
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  /** "T-00012" */
  number: string;
  subject: string;
  category: ContactTopic;
  status: TicketStatus;
  /** The latest message, shortened. */
  preview: string | null;
  lastFromStaff: boolean;
  messagesCount: number;
  createdAt: string;
  lastActivityAt: string;
  closedAt: string | null;
  /** Admin only. */
  student?: { id: string; code?: string; name: string | null; email: string | null; mobile: string | null };
  /** Detail view only: the whole conversation, oldest first. */
  messages?: TicketMessage[];
}

export interface NewTicket {
  category: ContactTopic;
  subject: string;
  message: string;
}

/** Student portal → Messages. */
export const supportService = {
  list: (): Promise<SupportTicket[]> => http.get("/support/tickets"),
  get: (id: string): Promise<SupportTicket> => http.get(`/support/tickets/${id}`),
  create: (t: NewTicket): Promise<SupportTicket> => http.post("/support/tickets", t),
  reply: (id: string, body: string): Promise<SupportTicket> => http.post(`/support/tickets/${id}/messages`, { body }),
  close: (id: string): Promise<SupportTicket> => http.post(`/support/tickets/${id}/close`),
};

/** Super admin → Messages → Queries. */
export const adminSupportService = {
  list: (status: TicketStatus | "all" = "all", search?: string): Promise<{ counts: Partial<Record<TicketStatus, number>>; items: SupportTicket[] }> =>
    http.get("/admin/support-tickets", { query: { status, search: search || undefined } }),
  get: (id: string): Promise<SupportTicket> => http.get(`/admin/support-tickets/${id}`),
  reply: (id: string, body: string): Promise<SupportTicket> => http.post(`/admin/support-tickets/${id}/messages`, { body }),
  setStatus: (id: string, status: TicketStatus): Promise<SupportTicket> => http.put(`/admin/support-tickets/${id}`, { status }),
  remove: (id: string): Promise<{ deleted: boolean }> => http.delete(`/admin/support-tickets/${id}`),
};

export const TICKET_STATUS: Record<TicketStatus, { label: string; studentLabel: string; tone: "warning" | "success" | "neutral" }> = {
  open: { label: "Waiting for reply", studentLabel: "Sent — waiting for reply", tone: "warning" },
  answered: { label: "Answered", studentLabel: "New reply", tone: "success" },
  closed: { label: "Closed", studentLabel: "Closed", tone: "neutral" },
};
