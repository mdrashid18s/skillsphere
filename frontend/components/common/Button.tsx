import Link from "next/link";
import { forwardRef, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";

/*
 * One button system for the whole site.
 *   primary / accent → brand navy #1C2541, white text (the main action on a screen)
 *   secondary        → pale indigo fill, indigo text (a supporting action)
 *   outline          → white with a hairline border (neutral actions)
 *   ghost            → text only, tinted on hover (toolbars, inline actions)
 *   success          → emerald, white text (confirm / completed actions)
 *   info             → pale blue fill, blue text (copy, data actions)
 *   violet           → iris, white text (share / invite)
 *   danger           → destructive actions
 *   white / glass    → for dark surfaces
 * Focus: a 2px ring with an offset. Pressed: moves down 1px. Disabled: 50% opacity, no pointer.
 */
type Variant = "primary" | "accent" | "secondary" | "outline" | "ghost" | "success" | "info" | "violet" | "danger" | "white" | "glass";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold tracking-[-0.005em] transition-[background-color,border-color,color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:pointer-events-none disabled:opacity-50 active:translate-y-px [&_svg]:shrink-0";

const solid = "bg-accent-400 text-white shadow-[0_1px_2px_rgba(16,24,40,0.14),inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-[#28335A] active:bg-accent-500 focus-visible:ring-royal-500/60";

const variants: Record<Variant, string> = {
  primary: solid,
  accent: solid,
  secondary: "bg-royal-50 text-royal-700 ring-1 ring-inset ring-royal-100 hover:bg-royal-100 hover:text-royal-800 focus-visible:ring-royal-500/60",
  outline: "border border-navy-200 bg-white text-navy-800 shadow-[0_1px_2px_rgba(16,24,40,0.05)] hover:border-navy-300 hover:bg-navy-50 hover:text-navy-900 focus-visible:ring-royal-500/50",
  ghost: "text-navy-600 hover:bg-navy-100/70 hover:text-navy-900 focus-visible:ring-royal-500/50",
  success: "bg-success-600 text-white shadow-[0_1px_2px_rgba(16,24,40,0.14),inset_0_1px_0_rgba(255,255,255,0.1)] hover:bg-success-700 focus-visible:ring-success-500/50",
  info: "bg-info-50 text-info-700 ring-1 ring-inset ring-info-200 hover:bg-info-100 hover:text-info-800 focus-visible:ring-info-500/50",
  violet: "bg-iris-600 text-white shadow-[0_1px_2px_rgba(16,24,40,0.14),inset_0_1px_0_rgba(255,255,255,0.1)] hover:bg-iris-700 focus-visible:ring-iris-500/50",
  danger: "bg-danger-600 text-white shadow-[0_1px_2px_rgba(16,24,40,0.14)] hover:bg-danger-700 focus-visible:ring-danger-500/50",
  white: "bg-white text-navy-900 shadow-soft hover:bg-navy-50 focus-visible:ring-white/60 focus-visible:ring-offset-navy-900",
  glass: "border border-white/20 bg-white/10 text-white backdrop-blur-sm hover:border-white/30 hover:bg-white/20 focus-visible:ring-white/60 focus-visible:ring-offset-navy-900",
};

const sizes: Record<Size, string> = {
  sm: "h-8 rounded-lg px-3 text-[13px] [&_svg]:h-3.5 [&_svg]:w-3.5",
  md: "h-10 px-4 text-sm [&_svg]:h-4 [&_svg]:w-4",
  lg: "h-11 px-5 text-[15px] [&_svg]:h-[18px] [&_svg]:w-[18px]",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, leftIcon, rightIcon, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={cn(base, variants[variant], sizes[size], className)} {...rest}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
});

interface ButtonLinkProps extends ComponentProps<typeof Link> {
  variant?: Variant;
  size?: Size;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export function ButtonLink({ variant = "primary", size = "md", leftIcon, rightIcon, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link className={cn(base, variants[variant], sizes[size], className)} {...rest}>
      {leftIcon}
      {children}
      {rightIcon}
    </Link>
  );
}
