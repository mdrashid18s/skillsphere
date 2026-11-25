"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, KeyRound, Lock, Mail } from "lucide-react";
import { Button } from "@/components/common/Button";
import { Field, PasswordField } from "@/components/common/Input";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { passwordService } from "@/services/extras.service";
import { resendOtp } from "@/services/auth.service";
import { ApiError } from "@/types/api";
import { writeJSON } from "@/utils/storage";
import { cleanEmail, emailError, passwordError } from "@/utils/validation";
import { greetingName } from "@/utils/format";
import { homeFor } from "./RedirectIfSignedIn";

/** Step 1: email → 6-digit code by email. Step 2: code + new password → signed in. */
export function ForgotPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const { acceptSession } = useAuth();
  const [step, setStep] = useState<"email" | "reset">("email");
  const [email, setEmail] = useState(() => cleanEmail(params.get("email") ?? ""));
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; code?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [demoOtp, setDemoOtp] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [loading, setLoading] = useState(false);
  const [unverified, setUnverified] = useState(false);

  /** Unverified account: send a new sign-up code and go to the verification page. */
  const verifyNow = async () => {
    try {
      const r = await resendOtp(email);
      writeJSON("ss_pending_verification", { email: r.email, resendAvailableIn: r.resendAvailableIn, demoOtp: r.demoOtp, at: Date.now() }, "session");
    } catch {
      /* a code may still be valid */
    }
    router.push(`/verify-email?email=${encodeURIComponent(email)}`);
  };

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async (resend = false) => {
    const e = emailError(email);
    setErrors({ email: e });
    if (e) return;
    setLoading(true);
    setFormError(null);
    try {
      const r = await passwordService.forgot(email, resend);
      setDemoOtp(r.demoOtp ?? null);
      setWait(r.resendAvailableIn);
      setStep("reset");
      toast.success(resend ? "A new code is on its way." : "A 6-digit code has been sent to your email.");
    } catch (err) {
      if (err instanceof ApiError && (err.code === "account_not_found" || err.code === "email_unverified")) {
        setStep("email");
        setUnverified(err.code === "email_unverified");
        setErrors({ email: err.message });
        setFormError(null);
      } else setFormError(err instanceof Error ? err.message : "Couldn't send the code.");
    } finally {
      setLoading(false);
    }
  };

  const reset = async () => {
    const v = { code: /^\d{6}$/.test(code) ? undefined : "Enter the 6-digit code from the email.", password: passwordError(password) };
    setErrors(v);
    if (v.code || v.password) return;
    setLoading(true);
    setFormError(null);
    try {
      const s = await passwordService.reset(email, code, password);
      acceptSession(s, true);
      toast.success(`Password changed. Welcome back, ${greetingName(s.user.name)}`);
      router.replace(homeFor(s.user.role));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Couldn't reset the password.");
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void (step === "email" ? send() : reset());
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      {step === "email" ? (
        <div>
          <Field
            floatingMessage
            label="Email address"
            type="email"
            autoComplete="email"
            icon={<Mail className="h-4 w-4" />}
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(cleanEmail(e.target.value));
              setErrors({});
              setUnverified(false);
            }}
            error={errors.email}
          />
          {unverified && (
            <button type="button" onClick={() => void verifyNow()} className="mt-7 w-full rounded-xl border border-accent-300 bg-accent-50 px-3.5 py-2.5 text-sm font-semibold text-navy-900 hover:bg-accent-100">
              Verify this email now
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3 rounded-xl bg-surface px-3.5 py-2.5 text-sm text-navy-600 ring-1 ring-inset ring-navy-100">
            <span className="min-w-0 truncate">
              Code sent to <span className="font-semibold text-navy-900">{email}</span>
            </span>
            <button type="button" onClick={() => setStep("email")} className="shrink-0 font-semibold text-primary-700 hover:underline">
              Change
            </button>
          </div>
          {demoOtp && (
            <button type="button" onClick={() => setCode(demoOtp)} className="w-full rounded-xl border border-dashed border-accent-400 bg-accent-50 px-3.5 py-2.5 text-left text-sm text-navy-700">
              Email is not set up yet. Your code: <span className="font-mono font-bold tracking-widest text-navy-900">{demoOtp}</span> <span className="text-xs text-navy-500">(tap to fill)</span>
            </button>
          )}
          <Field
            floatingMessage
            label="6-digit code"
            inputMode="numeric"
            autoComplete="one-time-code"
            icon={<KeyRound className="h-4 w-4" />}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            error={errors.code}
          />
          <PasswordField floatingMessage label="New password" autoComplete="new-password" icon={<Lock className="h-4 w-4" />} placeholder="At least 8 characters, letters and numbers" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        </>
      )}

      <div>
        <Button type="submit" size="lg" className="w-full" loading={loading}>
          {step === "email" ? "Send reset code" : "Set new password"}
        </Button>
        {step === "reset" && (
          <p className="mt-3 text-center text-sm text-navy-500">
            Didn&apos;t get it? Check spam, or{" "}
            <button type="button" disabled={wait > 0 || loading} onClick={() => void send(true)} className="font-semibold text-primary-700 hover:underline disabled:text-navy-400 disabled:no-underline">
              {wait > 0 ? `resend in ${wait}s` : "resend the code"}
            </button>
          </p>
        )}
        {formError && (
          <p role="alert" className="mt-3 rounded-xl border border-danger-500/20 bg-danger-50 px-3.5 py-2.5 text-center text-sm text-danger-700">
            {formError}
          </p>
        )}
      </div>

      <button type="button" onClick={() => router.push("/signin")} className="mx-auto flex items-center gap-1.5 text-sm font-medium text-navy-500 hover:text-navy-900">
        <ArrowLeft className="h-4 w-4" /> Back to sign in
      </button>
    </form>
  );
}
