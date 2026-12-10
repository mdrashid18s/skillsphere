import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/utils/cn";

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("min-w-0 rounded-2xl border border-navy-100 bg-white shadow-card", className)} {...rest} />;
}

export function CardHeader({ title, subtitle, action, className }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    // Title and action share a row while both fit; when the title would get narrower than ~14rem the
    // action wraps to its own line below (never squeezing the title or spilling out of the card).
    <div className={cn("flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-5 pt-5 sm:px-6 sm:pt-6", className)}>
      <div className="min-w-0 flex-1 basis-56">
        <h3 className="break-words font-display text-[15px] font-semibold leading-6 text-navy-900">{title}</h3>
        {subtitle && <p className="mt-0.5 break-words text-[13px] leading-5 text-navy-400">{subtitle}</p>}
      </div>
      {action && <div className="min-w-0 max-w-full shrink-0">{action}</div>}
    </div>
  );
}

export function CardBody({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 pb-5 pt-4 sm:px-6 sm:pb-6", className)} {...rest} />;
}