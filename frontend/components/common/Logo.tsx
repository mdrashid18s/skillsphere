import Link from "next/link";
import { cn } from "@/utils/cn";
import { APP_NAME } from "@/utils/config";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={cn("h-8 w-8 shrink-0", className)} fill="none" aria-hidden>
      <defs>
        <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="45%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="goldCapDark" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#92400E" />
        </linearGradient>
      </defs>

      {/* Dark container tile */}
      <rect width="36" height="36" rx="10" fill="#0A0E17" />
      <rect x="0.5" y="0.5" width="35" height="35" rx="9.5" stroke="#F59E0B" strokeOpacity="0.45" />

      {/* Golden arc swoop encircling the logo */}
      <path
        d="M26 29 C17 31.5 7 27 5.5 18 C4.5 12 9 7.5 14 7"
        stroke="url(#goldGrad)"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Graduation Cap Top (Diamond) */}
      <polygon points="18.5,7.5 30,12.5 18.5,17.5 7,12.5" fill="url(#goldGrad)" />

      {/* Graduation Cap Base (Skull Cap under diamond) */}
      <path
        d="M12 14.8v3.2c0 2.2 2.9 4 6.5 4s6.5-1.8 6.5-4v-3.2"
        fill="url(#goldCapDark)"
      />

      {/* Tassel cord + bell */}
      <path
        d="M18.5 12.5 L27 16 L27 21"
        stroke="#FEF08A"
        strokeWidth="1.3"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="27" cy="21.5" r="1.2" fill="#FDE047" />
    </svg>
  );
}

export function Logo({ href = "/", className, light = false }: { href?: string; className?: string; light?: boolean }) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400",
        className
      )}
      aria-label={`${APP_NAME} home`}
    >
      <LogoMark />
      <span className="font-display text-[18px] font-bold tracking-tight">
        <span className={light ? "text-white" : "text-navy-950"}>Skill</span>
        <span className="text-amber-500">Sphere</span>
      </span>
    </Link>
  );
}
