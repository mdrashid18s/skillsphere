"use client";

import { track } from "@/utils/tracker";
import { useSite } from "@/contexts/SiteContext";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Info, MailCheck, PencilLine, RotateCw } from "lucide-react";
import { Button } from "@/components/common/Button";
import { OtpInput } from "./OtpInput";
import { SuccessCheck } from "./SuccessCheck";
import { resendOtp, verifyEmail } from "@/services/auth.service";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { readJSON, removeKey, writeJSON } from "@/utils/storage";
import { DEMO_MODE } from "@/utils/config";
import { signupDraft } from "@/utils/signupDraft";
import { ApiError } from "@/types/api";

interface Pending {
  email: string;
  resendAvailableIn: number;
  demoOtp?: string;
  at: number;
}

export function VerifyEmailForm() {
  const { href } = useSite();
  const params = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const { acceptSession } = useAuth();
  const email = params.get("email") ?? "";

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shake, setShake] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [demoOtp, setDemoOtp] = useState<string | undefined>();
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    const p = readJSON<Pending | null>("ss_pending_verification", null, "session");
    if (p && p.email === email) {
      setDemoOtp(p.demoOtp);
      setCooldown(Math.max(0, p.resendAvailableIn - Math.floor((Date.now() - p.at) / 1000)));
    }
  }, [email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const submit = async (value = code) => {
    if (value.length !== 6) {
      setError("Enter all 6 digits.");
      setShake((s) => s + 1);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const session = await verifyEmail(email, value);
      removeKey("ss_pending_verification", "session");
      signupDraft.clear();
      setVerified(true);
      setTimeout(() => {
        acceptSession(session);
        track({ category: "auth", action: "signup", step: 2, status: "success", label: "Email verified" });
      router.replace(href("/onboarding"));
      }, 1800);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Verification failed. Please try again.");
      setShake((s) => s + 1);
      setCode("");
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      const r = await resendOtp(email);
      writeJSON("ss_pending_verification", { email, resendAvailableIn: r.resendAvailableIn, demoOtp: r.demoOtp, at: Date.now() }, "session");
      setDemoOtp(r.demoOtp);
      setCooldown(r.resendAvailableIn);
      setError(null);
      setCode("");
      toast.success("New code sent", `Check ${email} for your new verification code.`);
    } catch (e) {
      toast.error("Couldn’t resend the code", e instanceof Error ? e.message : undefined);
    } finally {
      setResending(false);
    }
  };

  if (!email) {
    return (
      <div className="rounded-2xl border border-navy-100 bg-white p-6 text-center">
        <p className="text-navy-600">We couldn’t find an email to verify.</p>
        <Button className="mt-4" onClick={() => router.push(href("/signup"))}>
          Back to sign up
        </Button>
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      {verified ? (
        <motion.div key="ok" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center py-6 text-center" role="status">
          <SuccessCheck />
          <h2 className="mt-6 text-xl font-bold text-navy-900">Email verified</h2>
          <p className="mt-1 text-navy-500">Setting up your profile…</p>
        </motion.div>
      ) : (
        <motion.div key="form" exit={{ opacity: 0, y: -8 }}>
          <div className="mb-6 flex items-center gap-3 rounded-2xl border border-primary-100 bg-primary-50/60 p-4">
            <MailCheck className="h-5 w-5 shrink-0 text-primary-700" />
            <p className="min-w-0 flex-1 text-sm text-navy-700">
              Code sent to <span className="break-all font-semibold text-navy-900">{email}</span>. It expires in 10 minutes.
            </p>
            <button type="button" onClick={() => router.push("/signup?edit=1")} className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-navy-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-800 transition hover:border-navy-900">
              <PencilLine className="h-3.5 w-3.5" /> Edit
            </button>
          </div>
          {/* Until email (SMTP) is set up, the server returns the code so it can be shown here. */}
          {demoOtp && (
            <div className="mb-6 flex items-center gap-3 rounded-2xl border border-accent-300 bg-accent-50 p-4">
              <Info className="h-5 w-5 shrink-0 text-accent-600" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-accent-700">{DEMO_MODE ? "Demo mode" : "Email not set up yet"} · your code</p>
                <p className="mt-0.5 font-mono text-2xl font-bold tracking-[0.3em] text-navy-900">{demoOtp}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCode(demoOtp);
                  setError(null);
                }}
                className="shrink-0 rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-navy-800"
              >
                Auto-fill
              </button>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <OtpInput value={code} onChange={(v) => { setCode(v); setError(null); }} error={!!error} disabled={loading} shakeKey={shake} onComplete={(v) => void submit(v)} />
            <p className="mt-3 min-h-[20px] text-sm text-danger-600" role="alert">
              {error}
            </p>
            <Button type="submit" size="lg" className="mt-3 w-full" loading={loading}>
              Verify email
            </Button>
          </form>
          <div className="mt-6 flex items-center justify-center gap-2 text-sm text-navy-500">
            Didn’t get it?
            <button type="button" onClick={resend} disabled={cooldown > 0 || resending} className="inline-flex items-center gap-1 font-semibold text-primary-700 hover:underline disabled:cursor-not-allowed disabled:text-navy-400 disabled:no-underline">
              <RotateCw className={resending ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
              {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
