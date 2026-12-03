"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { RotateCw, ShieldCheck } from "lucide-react";
import { contactService, type CaptchaChallenge } from "@/services/contact.service";
import { cn } from "@/utils/cn";

export interface CaptchaHandle {
  /** Loads a new picture and clears the typed code (after a failed or finished send). */
  refresh: () => void;
}

interface Props {
  value: string;
  onChange: (code: string) => void;
  onToken: (token: string) => void;
  error?: string;
  ref?: Ref<CaptchaHandle>;
}

/** Security check: a server-drawn code picture, a reload button and the box to type it in. */
export function Captcha({ value, onChange, onToken, error, ref }: Props) {
  const [challenge, setChallenge] = useState<CaptchaChallenge | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    onChange("");
    contactService
      .captcha()
      .then((c) => {
        setChallenge(c);
        onToken(c.token);
        // Get a fresh picture shortly before this one expires on the server.
        clearTimeout(timer.current);
        timer.current = setTimeout(load, Math.max(30, c.expiresIn - 30) * 1000);
      })
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load();
    return () => clearTimeout(timer.current);
  }, [load]);

  useImperativeHandle(ref, () => ({ refresh: load }), [load]);

  return (
    <div className="w-full sm:w-auto">
      <label htmlFor="contact-captcha" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium text-navy-700">
        <ShieldCheck className="h-4 w-4 text-royal-600" /> Security check *<span className="font-normal text-navy-400">(Aa, case-sensitive)</span>
      </label>
      <div className="flex items-stretch gap-2">
        <div className="relative h-12 w-[150px] shrink-0 overflow-hidden rounded-xl border border-navy-200 bg-[#F4F6FC]">
          {challenge && !failed && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={challenge.image} alt="Security code picture" draggable={false} className={cn("h-full w-full select-none object-cover transition-opacity", loading && "opacity-30")} />
          )}
          {failed && <span className="absolute inset-0 grid place-items-center px-2 text-center text-[12px] text-danger-600">Couldn’t load. Retry →</span>}
          {loading && !challenge && <span className="absolute inset-0 animate-pulse bg-navy-50" />}
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          aria-label="Show a new code"
          title="Show a new code"
          className="grid h-12 w-11 shrink-0 place-items-center rounded-xl border border-navy-200 text-navy-500 transition hover:border-royal-300 hover:bg-royal-50 hover:text-royal-700 disabled:opacity-60"
        >
          <RotateCw className={cn("h-4 w-4", loading && "animate-spin")} />
        </button>
        <input
          id="contact-captcha"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^A-Za-z0-9]/g, ""))}
          maxLength={8}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="Type code"
          aria-invalid={!!error || undefined}
          aria-describedby={error ? "contact-captcha-error" : undefined}
          className={cn(
            "h-12 w-full min-w-0 rounded-xl border bg-white px-3 font-mono text-[15px] font-semibold tracking-[0.25em] text-navy-900 outline-none transition placeholder:font-sans placeholder:text-[14px] placeholder:font-normal placeholder:tracking-normal placeholder:text-navy-300 focus:ring-4 sm:w-[130px]",
            error ? "border-danger-500/70 focus:border-danger-500 focus:ring-danger-50" : "border-navy-200 focus:border-primary-400 focus:ring-primary-100",
          )}
        />
      </div>
      {error && (
        <p id="contact-captcha-error" className="mt-1.5 text-[13px] text-danger-600">
          {error}
        </p>
      )}
    </div>
  );
}
