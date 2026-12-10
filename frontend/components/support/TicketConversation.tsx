"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Headset, SendHorizontal } from "lucide-react";
import type { SupportTicket } from "@/services/support.service";
import { Button } from "@/components/common/Button";
import { formatDate } from "@/utils/format";
import { cn } from "@/utils/cn";

/**
 * A ticket's conversation as chat bubbles plus a reply box. The viewer's own messages sit on the
 * right (the student's for a student, the team's for an admin).
 */
export function TicketConversation({
  ticket,
  viewer,
  onReply,
  placeholder,
  note,
}: {
  ticket: SupportTicket;
  viewer: "student" | "admin";
  onReply: (body: string) => Promise<void>;
  placeholder?: string;
  /** Small line above the reply box, e.g. "Writing again re-opens this ticket." */
  note?: string;
}) {
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string>();
  const end = useRef<HTMLDivElement>(null);
  const messages = ticket.messages ?? [];

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages.length, ticket.id]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!body.trim()) {
      setError("Write a message first.");
      return;
    }
    setSending(true);
    setError(undefined);
    try {
      await onReply(body.trim());
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't send. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="max-h-[52vh] min-h-[200px] flex-1 space-y-4 overflow-y-auto bg-surface/60 px-4 py-5 sm:px-6">
        {messages.map((m) => {
          const mine = viewer === "admin" ? m.fromStaff : !m.fromStaff;
          return (
            <div key={m.id} className={cn("flex gap-2.5", mine && "flex-row-reverse")}>
              <span
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full text-[12px] font-bold",
                  m.fromStaff ? "bg-navy-900 text-white" : "bg-royal-100 text-royal-700",
                )}
                aria-hidden
              >
                {m.fromStaff ? <Headset className="h-4 w-4" /> : (m.author ?? "S").charAt(0).toUpperCase()}
              </span>
              <div className={cn("max-w-[80%] min-w-0", mine && "items-end text-right")}>
                <p className={cn("mb-1 text-[11px] text-navy-400", mine && "text-right")}>
                  <span className="font-semibold text-navy-600">{m.fromStaff ? "Support team" : (m.author ?? "Student")}</span> ·{" "}
                  {formatDate(m.createdAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </p>
                <div
                  className={cn(
                    "inline-block whitespace-pre-line break-words rounded-2xl px-4 py-2.5 text-left text-sm leading-relaxed",
                    mine ? "rounded-tr-md bg-navy-900 text-white" : "rounded-tl-md border border-navy-100 bg-white text-navy-800",
                  )}
                >
                  {m.body}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>

      <form onSubmit={send} className="border-t border-navy-100 bg-white p-3 sm:p-4">
        {note && <p className="mb-2 text-xs text-navy-500">{note}</p>}
        <div className="flex items-end gap-2">
          <textarea
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setError(undefined);
            }}
            onKeyDown={(e) => {
              // Ctrl / ⌘ + Enter sends.
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void send(e);
            }}
            rows={2}
            maxLength={5000}
            placeholder={placeholder ?? "Write a reply…"}
            aria-label="Reply"
            className={cn(
              "min-h-[44px] flex-1 resize-y rounded-xl border bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-navy-400 focus:outline-none focus:ring-4",
              error ? "border-danger-300 focus:ring-danger-100" : "border-navy-200 focus:border-primary-400 focus:ring-primary-100",
            )}
          />
          <Button type="submit" loading={sending} leftIcon={<SendHorizontal className="h-4 w-4" />} className="h-11 shrink-0">
            Send
          </Button>
        </div>
        {error && <p className="mt-1.5 text-xs text-danger-600">{error}</p>}
      </form>
    </div>
  );
}
