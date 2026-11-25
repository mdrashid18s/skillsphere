"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { motion } from "framer-motion";
import { cn } from "@/utils/cn";

interface Props {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  error?: boolean;
  disabled?: boolean;
  /** Changes on each failed attempt to replay the shake animation. */
  shakeKey?: number;
  onComplete?: (v: string) => void;
}

export function OtpInput({ value, onChange, length = 6, error, disabled, shakeKey = 0, onComplete }: Props) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  const setAt = (i: number, d: string) => {
    const arr = [...digits];
    arr[i] = d;
    const next = arr.join("").slice(0, length);
    onChange(next);
    if (next.length === length && !arr.includes("")) onComplete?.(next);
  };

  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (digits[i]) setAt(i, "");
      else if (i > 0) {
        setAt(i - 1, "");
        refs.current[i - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
    else if (e.key === "ArrowRight" && i < length - 1) refs.current[i + 1]?.focus();
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, length);
    if (!text) return;
    e.preventDefault();
    onChange(text);
    refs.current[Math.min(text.length, length - 1)]?.focus();
    if (text.length === length) onComplete?.(text);
  };

  return (
    <motion.div key={shakeKey} animate={shakeKey ? { x: [0, -8, 8, -6, 6, -3, 3, 0] } : {}} transition={{ duration: 0.45 }} className="flex justify-between gap-2 sm:gap-3" role="group" aria-label="6-digit verification code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          value={d}
          onPaste={onPaste}
          onKeyDown={(e) => onKey(i, e)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(-1);
            if (!v) return;
            setAt(i, v);
            if (i < length - 1) refs.current[i + 1]?.focus();
          }}
          className={cn(
            "h-14 w-full min-w-0 rounded-xl border bg-white text-center font-display text-2xl font-semibold text-navy-900 transition focus:outline-none focus:ring-4 disabled:bg-navy-50 sm:h-16",
            error ? "border-danger-500/70 focus:ring-danger-50" : d ? "border-primary-300 focus:ring-primary-100" : "border-navy-200 focus:border-primary-400 focus:ring-primary-100",
          )}
        />
      ))}
    </motion.div>
  );
}
