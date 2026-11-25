"use client";

import { track } from "@/utils/tracker";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { GraduationCap, KeyRound, Lock, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/common/Button";
import { Field, PasswordField } from "@/components/common/Input";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { ApiError } from "@/types/api";
import { greetingName } from "@/utils/format";
import { homeFor } from "./RedirectIfSignedIn";
import { cleanEmail, hasErrors, validateSignin, type FieldErrors, type SigninForm as Form } from "@/utils/validation";
import { DEMO_MODE } from "@/utils/config";
import { resendOtp, TwoFactorRequired, verifyTwoFactor } from "@/services/auth.service";
import type { AuthSession } from "@/types/auth";
import { writeJSON } from "@/utils/storage";

const DEMO_ACCOUNTS = [
  { label: "Student with history", email: "student@demo.skillsphere.app", password: "Demo@1234", icon: GraduationCap },
  { label: "Admin", email: "admin@demo.skillsphere.app", password: "Admin@1234", icon: ShieldCheck },
];

export function SigninForm() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const { signin, acceptSession } = useAuth();
  const [challenge, setChallenge] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [form, setForm] = useState<Form>({ email: "", password: "" });
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<FieldErrors<Form>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [loading, setLoading] = useState(false);

  const go = async (f: Form) => {
    const v = validateSignin(f);
    setErrors(v);
    if (hasErrors(v)) return;
    setLoading(true);
    setFormError(null);
    setUnverified(false);
    try {
      finish(await signin({ email: f.email.trim(), password: f.password, remember }));
    } catch (e) {
      if (e instanceof TwoFactorRequired) {
        // Password was right; the authenticator code comes next.
        setChallenge(e.challenge);
        setCode("");
        return;
      }
      if (e instanceof ApiError && e.code === "email_unverified") setUnverified(true);
      track({ category: "auth", action: "signin", status: "error", error: e instanceof Error ? e.message : "Sign in failed." });
      setFormError(e instanceof Error ? e.message : "Sign in failed.");
    } finally {
      setLoading(false);
    }
  };

  const finish = (s: AuthSession) => {
    track({ category: "auth", action: "signin", status: "success", label: s.user.role });
    toast.success(`Welcome back, ${greetingName(s.user.name)}`);
    // Students go to their dashboard, staff to the admin panel. ?next= is followed only inside that area.
    const staff = s.user.role !== "student";
    const home = homeFor(s.user.role);
    const next = params.get("next");
    const safeNext = next && next.startsWith("/") && !next.startsWith("//") && next.startsWith("/super-admin") === staff ? next : null;
    router.replace(safeNext ?? home);
  };

  /** Second step: the 6-digit code from the authenticator app. */
  const sendCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!challenge || !/^\d{6}$/.test(code)) {
      setFormError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    setLoading(true);
    setFormError(null);
    try {
      const s = await verifyTwoFactor(challenge, code);
      acceptSession(s, remember);
      finish(s);
    } catch (err) {
      if (err instanceof ApiError && err.code === "two_factor_expired") setChallenge(null);
      setFormError(err instanceof Error ? err.message : "That code is not right.");
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  const verifyNow = async () => {
    try {
      const r = await resendOtp(form.email.trim());
      writeJSON("ss_pending_verification", { email: r.email, resendAvailableIn: r.resendAvailableIn, demoOtp: r.demoOtp, at: Date.now() }, "session");
    } catch {
      /* code may still be valid – continue to verification page */
    }
    router.push(`/verify-email?email=${encodeURIComponent(form.email.trim())}`);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void go(form);
  };

  if (challenge) {
    return (
      <form onSubmit={sendCode} noValidate className="space-y-6">
        <div className="flex items-start gap-3 rounded-xl bg-surface px-3.5 py-3 text-sm text-navy-700 ring-1 ring-inset ring-navy-100">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent-600" />
          <span>
            <span className="block font-semibold text-navy-900">2-step sign-in</span>
            Open your authenticator app and enter the 6-digit code for SkillSphere.
          </span>
        </div>
        <Field floatingMessage label="Authenticator code" inputMode="numeric" autoComplete="one-time-code" autoFocus icon={<KeyRound className="h-4 w-4" />} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        <div>
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Verify and sign in
          </Button>
          {formError && (
            <p role="alert" className="mt-3 rounded-xl border border-danger-500/20 bg-danger-50 px-3.5 py-2.5 text-center text-sm text-danger-700">
              {formError}
            </p>
          )}
        </div>
        <button type="button" onClick={() => { setChallenge(null); setFormError(null); }} className="mx-auto block text-sm font-medium text-navy-500 hover:text-navy-900">
          Use a different account
        </button>
      </form>
    );
  }

  return (
    <div>
      {/* Messages never push the Sign in button: field errors sit in the gap under each field,
          and the server error appears below the button. */}
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        <Field floatingMessage label="Email address" type="email" autoComplete="email" icon={<Mail className="h-4 w-4" />} placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: cleanEmail(e.target.value) })} error={errors.email} />
        <PasswordField floatingMessage label="Password" autoComplete="current-password" icon={<Lock className="h-4 w-4" />} placeholder="Your password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={errors.password} />
        <div className="flex items-center justify-between text-sm">
          <label className="flex items-center gap-2 text-navy-600">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded border-navy-300 text-primary-700 focus:ring-primary-300" />
            Keep me signed in
          </label>
          <Link href={`/forgot-password${form.email ? `?email=${encodeURIComponent(form.email)}` : ""}`} className="font-medium text-primary-700 hover:underline">
            Forgot password?
          </Link>
        </div>
        <div>
          <Button type="submit" size="lg" className="w-full" loading={loading}>
            Sign in
          </Button>
          {formError && (
            <p role="alert" className="mt-3 rounded-xl border border-danger-500/20 bg-danger-50 px-3.5 py-2.5 text-center text-sm text-danger-700">
              {formError}
              {unverified && (
                <button type="button" onClick={verifyNow} className="ml-1 font-semibold underline">
                  Verify now
                </button>
              )}
            </p>
          )}
        </div>
      </form>

      {DEMO_MODE && (
        <div className="mt-8">
          <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-navy-400">
            <span className="h-px flex-1 bg-navy-100" /> Demo accounts <span className="h-px flex-1 bg-navy-100" />
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {DEMO_ACCOUNTS.map((a) => (
              <button
                key={a.email}
                type="button"
                disabled={loading}
                onClick={() => {
                  const f = { email: a.email, password: a.password };
                  setForm(f);
                  void go(f);
                }}
                className="flex items-center gap-3 rounded-xl border border-navy-100 bg-white px-3.5 py-3 text-left text-sm transition hover:border-primary-200 hover:bg-primary-50/40 disabled:opacity-50"
              >
                <a.icon className="h-4 w-4 text-primary-700" />
                <span>
                  <span className="block font-semibold text-navy-800">{a.label}</span>
                  <span className="block text-xs text-navy-400">{a.email.split("@")[0]}@demo…</span>
                </span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-navy-400">Or sign up with any email to experience first-time onboarding.</p>
        </div>
      )}
    </div>
  );
}
