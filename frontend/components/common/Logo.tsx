import Link from "next/link";
import { cn } from "@/utils/cn";
import { APP_NAME } from "@/utils/config";
import { withBase } from "@/utils/paths";

/** The logo (transparent PNG) on a white tile with a hairline border, so it reads on light and dark backgrounds. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-navy-100 bg-white p-0.5 shadow-[0_1px_2px_rgba(16,24,40,0.08)]",
        className
      )}
    >
      {/* A 256 px copy of logo.png (instead of the 999 px, 657 KB original): the tile is at most 80 px, so it looks the same even on 3× screens. */}
      <img
        src={withBase("/logo-mark.png")}
        width={256}
        height={256}
        decoding="async"
        alt={`${APP_NAME} — Adaptive Online Mock Tests for Class 1–12, NEET, JEE & BITSAT`}
        title={`${APP_NAME} Logo`}
        className="h-full w-full object-contain"
        loading="eager"
      />
    </div>
  );
}

export function Logo({
  href = "/",
  className,
  light = false,
  lightAccentClassName = "text-gold-300",
}: {
  href?: string;
  className?: string;
  light?: boolean;
  /** Colour of "Sphere" on dark backgrounds (the landing navbar uses the soft-cyan accent). */
  lightAccentClassName?: string;
}) {
  return (
    <Link
      href={href}
      title={`${APP_NAME} Home — Adaptive Online Tests for Classes 1–12, NEET, JEE & BITSAT`}
      className={cn(
        "inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400",
        className
      )}
      aria-label={`${APP_NAME} home`}
    >
      <LogoMark />
      <span className="font-display text-[19px] font-bold tracking-tight">
        <span className={light ? "text-white" : "text-accent-400"}>Skill</span>
        <span className={light ? lightAccentClassName : "text-accent-400"}>Sphere</span>
      </span>
    </Link>
  );
}
