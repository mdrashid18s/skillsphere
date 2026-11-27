"use client";

import { track } from "@/utils/tracker";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, Gift, Lock, Mail, PencilLine, Phone, User } from "lucide-react";
import { Button } from "@/components/common/Button";
import { Field, PasswordField } from "@/components/common/Input";
import { PasswordStrength } from "./PasswordStrength";
import { signup } from "@/services/auth.service";
import { ApiError } from "@/types/api";
import { useToast } from "@/contexts/ToastContext";
import { cleanEmail, cleanMobile, cleanName, hasErrors, validateSignup, type FieldErrors, type SignupForm as Form } from "@/utils/validation";
import { signupDraft } from "@/utils/signupDraft";
import { writeJSON } from "@/utils/storage";

const EMPTY: Form = { name: "", mobile: "", email: "", password: "" };
const CLEAN: Partial<Record<keyof Form, (v: string) => string>> = { name: cleanName, mobile: cleanMobile, email: cleanEmail };

/** Sign-up asks only for name, mobile, email and password. */
export function SignupForm() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const editing = params.get("edit") === "1";
  const [form, setForm] = useState<Form>(EMPTY);
  // Email the OTP went to last time — replaced (if still unverified) when the student corrects it.
  const [previousEmail, setPreviousEmail] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors<Form>>({});
  const [touched, setTouched] = useState<Partial<Record<keyof Form, boolean>>>({});
  const [loading, setLoading] = useState(false);
  // Invite code from a friend's link (?ref=CODE) or typed in.
  const [referral, setReferral] = useState(() => (params.get("ref") ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16));
  const [showReferral, setShowReferral] = useState(false);

  // Coming back from "Wrong email? Edit details": restore everything they typed.
  useEffect(() => {
    if (!editing) return;
    const d = signupDraft.load();
    if (d) {
      setForm({ name: d.name, mobile: d.mobile, email: d.email, password: d.password });
      setPreviousEmail(d.email);
      setTouched({ name: true, mobile: true, email: true, password: !!d.password });
    }
  }, [editing]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = CLEAN[k] ? CLEAN[k]!(e.target.value) : e.target.value;
    const next = { ...form, [k]: value };
    setForm(next);
    // Validate as they type once the field has been visited (or the value was filtered).
    if (touched[k] || value !== e.target.value) {
      setTouched((t) => ({ ...t, [k]: true }));
      setErrors(validateSignup(next));
    }
  };
  const blur = (k: keyof Form) => () => {
    setTouched((t) => ({ ...t, [k]: true }));
    setErrors(validateSignup(form));
  };
  const err = (k: keyof Form) => (touched[k] ? errors[k] : undefined);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean: Form = { ...form, name: form.name.trim(), email: form.email.trim() };
    const v = validateSignup(clean);
    setErrors(v);
    setTouched({ name: true, mobile: true, email: true, password: true });
    if (hasErrors(v)) return;
    setLoading(true);
    try {
      const res = await signup({ ...clean, passwordConfirmation: clean.password, previousEmail: previousEmail && previousEmail !== clean.email ? previousEmail : undefined, referralCode: referral || undefined });
      signupDraft.save(clean);
      writeJSON("ss_pending_verification", { email: res.email, resendAvailableIn: res.resendAvailableIn, demoOtp: res.demoOtp, at: Date.now() }, "session");
      track({ category: "auth", action: "signup", step: 1, status: "success", label: "Details submitted, code sent" });
      toast.success("Check your inbox", `We sent a 6-digit code to ${res.email}.`);
      router.push(`/verify-email?email=${encodeURIComponent(res.email)}`);
    } catch (e2) {
      if (e2 instanceof ApiError && Object.keys(e2.errors).length) {
        setErrors(Object.fromEntries(Object.entries(e2.errors).map(([k, val]) => [k, val[0]])) as FieldErrors<Form>);
      } else toast.error("Couldn’t create your account", e2 instanceof Error ? e2.message : undefined);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {editing && previousEmail && (
        <p className="flex items-start gap-2 rounded-xl border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-sm text-navy-700">
          <PencilLine className="mt-0.5 h-4 w-4 shrink-0 text-accent-600" />
          Your details are kept. Correct anything (like the email) and we’ll send a new code.
        </p>
      )}
      <div className="grid gap-x-3 gap-y-3.5 sm:grid-cols-2">
        <Field label="Full name" autoComplete="name" icon={<User className="h-4 w-4" />} placeholder="Aarav Sharma" maxLength={60} value={form.name} onChange={set("name")} onBlur={blur("name")} error={err("name")} />
        <Field
          label="Mobile number"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          icon={<Phone className="h-4 w-4" />}
          placeholder="10-digit number"
          maxLength={10}
          value={form.mobile}
          onChange={set("mobile")}
          onBlur={blur("mobile")}
          error={err("mobile")}
        />
        <Field label="Email address" type="email" inputMode="email" autoComplete="email" icon={<Mail className="h-4 w-4" />} placeholder="you@example.com" value={form.email} onChange={set("email")} onBlur={blur("email")} error={err("email")} />
        <div>
          <PasswordField label="Password" autoComplete="new-password" icon={<Lock className="h-4 w-4" />} placeholder="8+ characters" value={form.password} onChange={set("password")} onBlur={blur("password")} error={err("password")} />
          <PasswordStrength password={form.password} />
        </div>
      </div>
      {referral && !showReferral ? (
        <p className="flex items-center gap-2 rounded-xl border border-dashed border-accent-300 bg-accent-50/70 px-3.5 py-2 text-sm text-navy-700">
          <Gift className="h-4 w-4 shrink-0 text-accent-600" />
          <span>
            Invite code <b translate="no">{referral}</b> applied: you get extra free tests after verifying your email.
          </span>
          <button type="button" onClick={() => setShowReferral(true)} className="ml-auto text-xs font-semibold text-navy-600 hover:text-navy-900">
            Change
          </button>
        </p>
      ) : (
        <div className="space-y-2">
          {/* Click opens the code field; click again collapses it. */}
          <button type="button" onClick={() => setShowReferral((v) => !v)} aria-expanded={showReferral} className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-600 hover:text-navy-900">
            <Gift className="h-4 w-4 text-accent-600" /> Have a friend's invite code?
            <ChevronDown className={`h-4 w-4 transition-transform ${showReferral ? "rotate-180" : ""}`} />
          </button>
          {showReferral && <Field label="Friend's invite code (optional)" icon={<Gift className="h-4 w-4" />} placeholder="e.g. AARAV7K2Q" value={referral} onChange={(e) => setReferral(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16))} />}
        </div>
      )}
      <Button type="submit" size="lg" className="w-full" loading={loading}>
        {editing && previousEmail ? "Save & send new code" : "Create account"}
      </Button>
      <p className="text-center text-xs text-navy-400">
        By creating an account you agree to our{" "}
        <Link href="/#" className="font-medium text-navy-600 hover:underline">
          Terms
        </Link>{" "}
        and{" "}
        <Link href="/#" className="font-medium text-navy-600 hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
    </form>
  );
}
