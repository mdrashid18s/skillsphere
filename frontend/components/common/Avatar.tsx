import { cn } from "@/utils/cn";
import { initials } from "@/utils/format";

export function Avatar({ name, size = "md", className }: { name: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const s = { sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-16 w-16 text-xl" }[size];
  return (
    <span aria-hidden className={cn("inline-grid shrink-0 place-items-center rounded-full bg-navy-900 font-semibold text-accent-300 ring-2 ring-white", s, className)}>
      {initials(name)}
    </span>
  );
}
