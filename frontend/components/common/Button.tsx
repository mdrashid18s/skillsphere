import Link from "next/link";
import { forwardRef, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/utils/cn";

/** primary = #18202F on light backgrounds · accent = gold #C9A24D with #18202F text, for dark backgrounds */
type Variant = "primary" | "accent" | "secondary" | "outline" | "ghost" | "danger" | "white" | "glass";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-4 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]";

const variants: Record<Variant, string> = {
  primary: "bg-primary-700 text-white shadow-[0_1px_0_rgba(255,255,255,0.15)_inset,0_6px_16px_-6px_rgba(24,32,47,0.45)] hover:bg-primary-800 focus-visible:ring-primary-200",
  accent: "bg-gradient-to-b from-[#DCBC6E] to-[#C29A43] text-navy-900 shadow-[0_1px_0_rgba(255,255,255,0.45)_inset,0_8px_22px_-10px_rgba(201,162,77,0.7)] hover:from-[#E4C77E] hover:to-[#CBA54E] focus-visible:ring-accent-400/40",
  secondary: "bg-primary-100 text-primary-800 hover:bg-primary-200 focus-visible:ring-primary-200",
  outline: "border border-navy-200 bg-white text-navy-800 hover:border-navy-300 hover:bg-navy-50 focus-visible:ring-primary-100",
  ghost: "text-navy-600 hover:bg-navy-100/70 hover:text-navy-900 focus-visible:ring-primary-100",
  danger: "bg-danger-600 text-white hover:bg-danger-700 focus-visible:ring-danger-50",
  white: "bg-white text-primary-800 shadow-soft hover:bg-primary-50 focus-visible:ring-white/40",
  glass: "border border-white/20 bg-white/10 text-white backdrop-blur-sm hover:bg-white/20 hover:border-white/30 focus-visible:ring-white/40",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-12 px-6 text-[15px]",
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
