"use client";

import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff, Mail, Phone, UserRound } from "lucide-react";
import { cn } from "@/utils/cn";
import { cleanEmail, cleanMobile, cleanName, emailError, mobileError, nameError } from "@/utils/validation";

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: ReactNode;
  icon?: ReactNode;
  trailing?: ReactNode;
  /** Show the error/hint in the gap below the field (no layout shift). Give the form ≥ 20px row gaps. */
  floatingMessage?: boolean;
  /** Compact height and spacing for dense forms. */
  compact?: boolean;
}

export const inputClass =
  "h-11 w-full rounded-xl border bg-white px-3.5 text-[15px] text-navy-900 placeholder:text-navy-300 transition focus:outline-none focus:ring-4 disabled:bg-navy-50";

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, error, hint, icon, trailing, floatingMessage, compact = false, className, id, ...rest }, ref) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descId = `${inputId}-desc`;
  return (
    <div className={cn(floatingMessage && "relative", className)}>
      <label htmlFor={inputId} className={cn("block font-medium text-navy-700", compact ? "mb-1 text-[12.5px]" : "mb-1.5 text-sm")}>
        {label}
      </label>
      <div className="relative">
        {icon && <span className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-navy-400", compact ? "left-3" : "left-3.5")}>{icon}</span>}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={!!error || undefined}
          aria-describedby={error || hint ? descId : undefined}
          className={cn(
            inputClass,
            compact && "h-9 rounded-lg px-3 text-sm",
            icon && (compact ? "pl-9" : "pl-10"),
            trailing && "pr-11",
            error ? "border-danger-500/70 focus:border-danger-500 focus:ring-danger-50" : "border-navy-200 focus:border-primary-400 focus:ring-primary-100",
          )}
          {...rest}
        />
        {trailing && <span className="absolute right-1.5 top-1/2 -translate-y-1/2">{trailing}</span>}
      </div>
      {(error || hint) && (
        <p id={descId} className={cn(floatingMessage ? "absolute left-0 top-full mt-1 text-xs leading-4" : compact ? "mt-1 text-[11.5px]" : "mt-1.5 text-[13px]", error ? "text-danger-600" : "text-navy-500")}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
});

/* ------------------------------------------------------------------ people's details
 * Use these for every name, mobile number and email box. They block disallowed characters as you
 * type and show the rule's message when you leave the field; an `error` from the form wins. */

interface PersonFieldProps extends Omit<FieldProps, "value" | "onChange" | "type"> {
  value: string;
  onValueChange: (value: string) => void;
  /** Empty is fine when false; anything typed must still be valid. Default true. */
  required?: boolean;
}

function usePersonField(value: string, check: (v: string, required: boolean) => string | undefined, required: boolean, error?: string) {
  const [touched, setTouched] = useState(false);
  return { shown: error ?? (touched && value ? check(value, required) : undefined), onBlur: () => setTouched(true) };
}

/** Letters and spaces only. */
export function NameField({ value, onValueChange, required = true, error, onBlur, icon, ...rest }: PersonFieldProps) {
  const f = usePersonField(value, nameError, required, error);
  return (
    <Field
      autoComplete="name"
      maxLength={60}
      icon={icon === undefined ? <UserRound className="h-4 w-4" /> : icon}
      {...rest}
      value={value}
      onChange={(e) => onValueChange(cleanName(e.target.value))}
      onBlur={(e) => {
        f.onBlur();
        onValueChange(value.trim());
        onBlur?.(e);
      }}
      error={f.shown}
    />
  );
}

/** Indian mobile: 10 digits starting 6–9; nothing else can be typed. */
export function MobileField({ value, onValueChange, required = true, error, onBlur, icon, placeholder = "10-digit mobile number", ...rest }: PersonFieldProps) {
  const f = usePersonField(value, mobileError, required, error);
  return (
    <Field
      type="tel"
      inputMode="numeric"
      autoComplete="tel-national"
      placeholder={placeholder}
      icon={icon === undefined ? <Phone className="h-4 w-4" /> : icon}
      {...rest}
      value={value}
      onChange={(e) => onValueChange(cleanMobile(e.target.value))}
      onBlur={(e) => {
        f.onBlur();
        onBlur?.(e);
      }}
      error={f.shown}
    />
  );
}

/** name@domain.tld; spaces are dropped and it is kept lower-case. */
export function EmailField({ value, onValueChange, required = true, error, onBlur, icon, ...rest }: PersonFieldProps) {
  const f = usePersonField(value, emailError, required, error);
  return (
    <Field
      type="email"
      inputMode="email"
      autoComplete="email"
      maxLength={120}
      icon={icon === undefined ? <Mail className="h-4 w-4" /> : icon}
      {...rest}
      value={value}
      onChange={(e) => onValueChange(cleanEmail(e.target.value))}
      onBlur={(e) => {
        f.onBlur();
        onBlur?.(e);
      }}
      error={f.shown}
    />
  );
}

export const PasswordField =forwardRef<HTMLInputElement, Omit<FieldProps, "type" | "trailing">>(function PasswordField(props, ref) {
  const [show, setShow] = useState(false);
  return (
    <Field
      ref={ref}
      type={show ? "text" : "password"}
      trailing={
        // One eye only (the browser's own reveal button is hidden in globals.css). The icon shows the
        // current state: crossed eye = password hidden, open eye = password visible; click to switch.
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-pressed={show}
          title={show ? "Hide password" : "Show password"}
          className={cn(
            "rounded-lg hover:bg-navy-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300",
            props.compact ? "p-1.5" : "p-2",
            show ? "text-navy-800" : "text-navy-400 hover:text-navy-700",
          )}
          aria-label={show ? "Hide password" : "Show password"}
        >
          {show ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        </button>
      }
      {...props}
    />
  );
});
