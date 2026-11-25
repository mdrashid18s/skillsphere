import Link from "next/link";
import { cn } from "@/utils/cn";
import { APP_NAME } from "@/utils/config";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} aria-hidden>
      <rect width="32" height="32" rx="9" fill="#18202F" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" fill="none" stroke="#C9A24D" strokeOpacity="0.55" />
      <path d="M9 20.5c2.2 1.6 4.6 2.4 7 2.4 3.4 0 5.6-1.6 5.6-4.1 0-5.4-11.9-2.8-11.9-9 0-2.5 2.4-4.3 6-4.3 2.1 0 4 .5 5.7 1.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="23.2" cy="9.4" r="2" fill="#C9A24D" />
    </svg>
  );
}

export function Logo({ href = "/", className, light = false }: { href?: string; className?: string; light?: boolean }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400", className)} aria-label={`${APP_NAME} home`}>
      <LogoMark />
      <span className={cn("font-display text-[17px] font-bold tracking-tight", light ? "text-white" : "text-navy-900")}>{APP_NAME}</span>
    </Link>
  );
}
