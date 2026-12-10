import { Mail, Phone } from "lucide-react";
import { cleanMobile } from "@/utils/validation";
import { cn } from "@/utils/cn";

/** WhatsApp mark: speech bubble with a phone handset. */
export function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M3.6 20.4l1.25-4.1A8.5 8.5 0 1 1 8.1 19.3z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />
      <path
        fill="currentColor"
        d="M9.2 7.5c.2-.35.45-.4.7-.4h.45c.2 0 .4.05.55.4l.75 1.8c.08.2.08.4-.05.58l-.5.68c-.12.17-.12.33-.02.5.5.9 1.55 1.95 2.55 2.45.18.1.35.08.48-.05l.7-.8c.15-.18.35-.2.55-.1l1.75.85c.2.1.3.22.3.4 0 .5-.22 1.15-.68 1.55-.5.42-1.35.62-2.35.33-1.1-.32-2.3-1.02-3.4-2.1-1.08-1.08-1.78-2.25-2.08-3.28-.28-.98-.03-1.78.25-2.2z"
      />
    </svg>
  );
}

/** Saved numbers are 10-digit Indian mobiles; links and display add +91. */
export const intlMobile = (n: string) => `91${cleanMobile(n)}`;
export const prettyMobile = (n: string) => {
  const d = cleanMobile(n);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : n;
};

/** WhatsApp chat link with a ready greeting. */
export const whatsappLink = (n: string, text: string) => `https://wa.me/${intlMobile(n)}?text=${encodeURIComponent(text)}`;

/**
 * Quick contact buttons (WhatsApp, Call, Email) for a person who wrote to us. Missing details
 * are left out.
 */
export function QuickContact({ name, phone, email, greeting, subject, className }: { name: string; phone?: string | null; email?: string | null; greeting: string; subject: string; className?: string }) {
  const btn = "inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition";
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {phone && (
        <a href={whatsappLink(phone, greeting)} target="_blank" rel="noopener noreferrer" className={cn(btn, "border-[#C3EFD3] bg-[#E8F9EF] text-[#128C7E] hover:bg-[#d6f4e2]")}>
          <WhatsAppIcon className="h-4 w-4" /> WhatsApp
        </a>
      )}
      {phone && (
        <a href={`tel:+${intlMobile(phone)}`} className={cn(btn, "border-info-200 bg-info-50 text-info-700 hover:bg-info-100")}>
          <Phone className="h-4 w-4" /> Call {prettyMobile(phone)}
        </a>
      )}
      {email && (
        <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}`} className={cn(btn, "border-navy-200 bg-white text-navy-800 hover:bg-navy-50")} title={`Email ${name}`}>
          <Mail className="h-4 w-4" /> Email
        </a>
      )}
    </div>
  );
}
