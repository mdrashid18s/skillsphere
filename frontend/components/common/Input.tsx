"use client";

import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/utils/cn";

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: ReactNode;
  icon?: ReactNode;
  trailing?: ReactNode;
  /** Show the error/hint in the gap below the field (no layout shift). Give the form ≥ 20px row gaps. */
  floatingMessage?: boolean;
}

export const inputClass =
  "h-11 w-full rounded-xl border bg-white px-3.5 text-[15px] text-navy-900 placeholder:text-navy-300 transition focus:outline-none focus:ring-4 disabled:bg-navy-50";

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, error, hint, icon, trailing, floatingMessage, className, id, ...rest }, ref) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descId = `${inputId}-desc`;
  return (
    <div className={cn(floatingMessage && "relative", className)}>
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-navy-700">
        {label}
      </label>
      <div className="relative">
        {icon && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-navy-400">{icon}</span>}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={!!error || undefined}
          aria-describedby={error || hint ? descId : undefined}
          className={cn(
            inputClass,
            icon && "pl-10",
            trailing && "pr-11",
            error ? "border-danger-500/70 focus:border-danger-500 focus:ring-danger-50" : "border-navy-200 focus:border-primary-400 focus:ring-primary-100",
          )}
          {...rest}
        />
        {trailing && <span className="absolute right-1.5 top-1/2 -translate-y-1/2">{trailing}</span>}
      </div>
      {(error || hint) && (
        <p id={descId} className={cn(floatingMessage ? "absolute left-0 top-full mt-1 text-xs leading-4" : "mt-1.5 text-[13px]", error ? "text-danger-600" : "text-navy-500")}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
});

export const PasswordField = forwardRef<HTMLInputElement, Omit<FieldProps, "type" | "trailing">>(function PasswordField(props, ref) {
  const [show, setShow] = useState(false);
  return (
    <Field
      ref={ref}
      type={show ? "text" : "password"}
      trailing={
        <button type="button" onClick={() => setShow((s) => !s)} className="rounded-lg p-2 text-navy-400 hover:bg-navy-50 hover:text-navy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300" aria-label={show ? "Hide password" : "Show password"}>
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      }
      {...props}
    />
  );
});
