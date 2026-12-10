"use client";

import { useState, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Gift,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  RotateCw,
  ShieldCheck,
  User,
  X,
  ChevronDown,
} from "lucide-react";
import { useAuthModal, type AuthModalView } from "@/contexts/AuthModalContext";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { Button } from "@/components/common/Button";
import { Field, PasswordField } from "@/components/common/Input";
import { OtpInput } from "./OtpInput";
import { PasswordStrength } from "./PasswordStrength";
import { Logo } from "@/components/common/Logo";
import { signup, checkEmailExists, verifyEmail, resendOtp, sendEmailOtp, verifyEmailCode } from "@/services/auth.service";
import { passwordService } from "@/services/extras.service";
import { ApiError } from "@/types/api";
import { DEMO_MODE } from "@/utils/config";
import { cn } from "@/utils/cn";
import { EMAIL_RE, cleanEmail, cleanMobile, cleanName, emailError, hasErrors, passwordError, validateSignup, validateSignin, type FieldErrors, type SignupForm as SForm, type SigninForm as LForm } from "@/utils/validation";
import { signupDraft } from "@/utils/signupDraft";
import { writeJSON } from "@/utils/storage";
import { greetingName } from "@/utils/format";
import { afterSignIn, homeFor } from "./RedirectIfSignedIn";

const DEMO_ACCOUNTS = [
  { label: "Student with history", email: "student@demo.skillsphere.app", password: "Demo@1234", icon: GraduationCap },
  { label: "Admin", email: "admin@demo.skillsphere.app", password: "Admin@1234", icon: ShieldCheck },
];

function generatePassword(): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const all = upper + lower + digits;
  const rand = (max: number) => {
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return a[0] % max;
    }
    return Math.floor(Math.random() * max);
  };
  const pick = (pool: string) => pool[rand(pool.length)];
  const chars = [pick(upper), pick(upper), pick(lower), pick(lower), pick(lower), pick(digits), pick(digits), pick(all), pick(all), pick(all)];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

export function AuthModal() {
  const router = useRouter();
  const toast = useToast();
  const { signin, acceptSession } = useAuth();
  const { isOpen, view, returnUrl, initialEmail, referralCode, onSuccess, closeAuthModal, setView, setInitialEmail } = useAuthModal();

  // Signup form state
  const [signupForm, setSignupForm] = useState<SForm>({ name: "", mobile: "", email: "", password: "" });
  const [signupErrors, setSignupErrors] = useState<FieldErrors<SForm>>({});
  const [signupTouched, setSignupTouched] = useState<Partial<Record<keyof SForm, boolean>>>({});
  const [signupLoading, setSignupLoading] = useState(false);
  const [emailExistsFlash, setEmailExistsFlash] = useState(false);
  const [referral, setReferral] = useState("");
  const [showReferral, setShowReferral] = useState(false);

  // Signin form state
  const [signinForm, setSigninForm] = useState<LForm>({ email: "", password: "" });
  const [signinErrors, setSigninErrors] = useState<FieldErrors<LForm>>({});
  const [signinError, setSigninError] = useState<string | null>(null);
  const [signinLoading, setSigninLoading] = useState(false);
  const [remember, setRemember] = useState(true);

  // Forgot / reset password state
  const [forgotStep, setForgotStep] = useState<"email" | "reset">("email");
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotCode, setForgotCode] = useState("");
  const [forgotPassword, setForgotPassword] = useState("");
  const [forgotErrors, setForgotErrors] = useState<{ email?: string; code?: string; password?: string }>({});
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotDemoOtp, setForgotDemoOtp] = useState<string | null>(null);
  const [forgotWait, setForgotWait] = useState(0);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotUnverified, setForgotUnverified] = useState(false);

  // Verification state
  const [verificationEmail, setVerificationEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [demoOtp, setDemoOtp] = useState<string | undefined>();

  // Inline Email Verification state
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [inlineOtpSent, setInlineOtpSent] = useState(false);
  const [sendingInlineOtp, setSendingInlineOtp] = useState(false);
  const [inlineOtpCode, setInlineOtpCode] = useState("");
  const [verifyingInlineOtp, setVerifyingInlineOtp] = useState(false);
  const [inlineOtpError, setInlineOtpError] = useState<string | null>(null);
  const [inlineDemoOtp, setInlineDemoOtp] = useState<string | null>(null);
  const [inlineCooldown, setInlineCooldown] = useState(0);
  const [showAutoPassword, setShowAutoPassword] = useState(true);
  const [copiedPassword, setCopiedPassword] = useState(false);

  const isEmailFormatValid = EMAIL_RE.test(signupForm.email.trim());

  // Inline cooldown timer
  useEffect(() => {
    if (inlineCooldown <= 0) return;
    const t = setTimeout(() => setInlineCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [inlineCooldown]);

  const handleSendInlineOtp = async () => {
    const e = signupForm.email.trim();
    if (!isEmailFormatValid || isEmailVerified) return;
    setSendingInlineOtp(true);
    setInlineOtpError(null);
    setEmailExistsFlash(false);
    try {
      const res = await sendEmailOtp(e);
      setInlineOtpSent(true);
      setInlineDemoOtp(res.demoOtp ?? null);
      setInlineCooldown(res.resendAvailableIn);
      setInlineOtpCode("");
      toast.success("Code sent", `We sent a 6-digit code to ${e}`);
    } catch (err) {
      if (err instanceof ApiError) {
        const msg = err.errors?.email?.[0] || err.message;
        if (msg && (msg.toLowerCase().includes("already exists") || msg.toLowerCase().includes("already been taken") || msg.toLowerCase().includes("already_registered"))) {
          setEmailExistsFlash(true);
          return;
        }
      }
      setInlineOtpError(err instanceof Error ? err.message : "Failed to send code.");
    } finally {
      setSendingInlineOtp(false);
    }
  };

  const handleVerifyInlineOtp = async (codeToVerify?: string) => {
    const code = (codeToVerify ?? inlineOtpCode).trim();
    if (code.length !== 6) {
      setInlineOtpError("Enter all 6 digits.");
      return;
    }
    setVerifyingInlineOtp(true);
    setInlineOtpError(null);
    try {
      await verifyEmailCode(signupForm.email.trim(), code);
      const generated = generatePassword();
      setSignupForm((f) => ({ ...f, password: generated }));
      setShowAutoPassword(true);
      setCopiedPassword(false);
      setIsEmailVerified(true);
      setInlineOtpSent(false);
      setInlineOtpError(null);
      toast.success("Email verified!", "A password has been generated — complete your signup.");
    } catch (err) {
      setInlineOtpError(err instanceof ApiError ? err.message : "Incorrect code. Please try again.");
    } finally {
      setVerifyingInlineOtp(false);
    }
  };

  // Sync initial email / referral when modal opens
  useEffect(() => {
    if (isOpen) {
      if (initialEmail) {
        setSignupForm((f) => ({ ...f, email: initialEmail }));
        setSigninForm((f) => ({ ...f, email: initialEmail }));
        setForgotEmail(cleanEmail(initialEmail));
        // Opened straight on "verify" (e.g. from a link or the forgot-password page): verify this email.
        if (view === "verify") setVerificationEmail(initialEmail);
      }
      if (referralCode) {
        setReferral(referralCode.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16));
        setShowReferral(true);
      }
      setEmailExistsFlash(false);
      setSigninError(null);
      setForgotError(null);
      setForgotErrors({});
      if (view === "forgot") {
        setForgotStep("email");
        setForgotUnverified(false);
      }
    }
  }, [isOpen, initialEmail, referralCode, view]);

  // Cooldown timer for OTP
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Cooldown timer for forgot-password resend
  useEffect(() => {
    if (forgotWait <= 0) return;
    const t = setTimeout(() => setForgotWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [forgotWait]);

  // Handle ESC key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAuthModal();
    };
    document.addEventListener("keydown", handleKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
    };
  }, [isOpen, closeAuthModal]);

  // Check email on blur
  const handleEmailBlur = async () => {
    setSignupTouched((t) => ({ ...t, email: true }));
    const e = signupForm.email.trim();
    if (!e || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return;
    try {
      const res = await checkEmailExists(e);
      if (res.exists) {
        setEmailExistsFlash(true);
      }
    } catch {
      // Ignore background check failure
    }
  };

  const handleSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean: SForm = { ...signupForm, name: signupForm.name.trim(), email: signupForm.email.trim() };
    const v = validateSignup(clean);
    if (!isEmailVerified) delete v.password;
    setSignupErrors(v);
    setSignupTouched({ name: true, mobile: true, email: true, password: isEmailVerified });
    if (hasErrors(v)) return;

    if (!isEmailVerified) {
      if (!inlineOtpSent) {
        await handleSendInlineOtp();
        setInlineOtpError("Please enter the 6-digit code to verify your email.");
      } else {
        setInlineOtpError("Please enter the 6-digit verification code to continue.");
      }
      return;
    }

    setSignupLoading(true);
    setEmailExistsFlash(false);
    try {
      const res = await signup({
        ...clean,
        passwordConfirmation: clean.password,
        autoPassword: true,
        referralCode: referral || undefined,
      });

      if (res.session) {
        acceptSession(res.session);
        signupDraft.clear();
        closeAuthModal();
        toast.success(`Welcome to SkillSphere, ${greetingName(res.session.user.name)}!`);
        if (onSuccess) {
          onSuccess();
        } else if (returnUrl) {
          router.push(returnUrl);
        } else {
          // New students first pick their class or entrance exam.
          router.replace(res.session.user.role === "student" ? "/onboarding" : homeFor(res.session.user.role));
        }
        return;
      }

      signupDraft.save(clean);
      writeJSON("ss_pending_verification", { email: res.email, resendAvailableIn: res.resendAvailableIn, demoOtp: res.demoOtp, at: Date.now() }, "session");
      setVerificationEmail(res.email);
      setDemoOtp(res.demoOtp);
      setCooldown(res.resendAvailableIn);
      setOtpCode("");
      setOtpError(null);
      setView("verify");
      toast.success("Code sent", `We sent a 6-digit code to ${res.email}`);
    } catch (err) {
      if (err instanceof ApiError) {
        const msg = err.errors?.email?.[0] || err.message;
        if (msg && (msg.toLowerCase().includes("already exists") || msg.toLowerCase().includes("already been taken") || msg.toLowerCase().includes("unique"))) {
          setEmailExistsFlash(true);
          return;
        }
        if (Object.keys(err.errors).length) {
          setSignupErrors(Object.fromEntries(Object.entries(err.errors).map(([k, val]) => [k, val[0]])) as FieldErrors<SForm>);
        } else {
          toast.error("Account creation failed", err.message);
        }
      } else {
        toast.error("Account creation failed", err instanceof Error ? err.message : "Something went wrong.");
      }
    } finally {
      setSignupLoading(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (otpCode.length !== 6) {
      setOtpError("Enter all 6 digits.");
      return;
    }
    setOtpLoading(true);
    setOtpError(null);
    try {
      const session = await verifyEmail(verificationEmail, otpCode);
      acceptSession(session);
      signupDraft.clear();
      closeAuthModal();
      toast.success(`Welcome to SkillSphere, ${greetingName(session.user.name)}!`);
      if (onSuccess) {
        onSuccess();
      } else if (returnUrl) {
        router.push(returnUrl);
      } else {
        router.push("/onboarding");
      }
    } catch (err) {
      setOtpError(err instanceof ApiError ? err.message : "Invalid code. Please try again.");
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setResending(true);
    try {
      const res = await resendOtp(verificationEmail);
      setCooldown(res.resendAvailableIn);
      setDemoOtp(res.demoOtp);
      setOtpError(null);
      toast.success("New code sent", `Check ${verificationEmail} for your code.`);
    } catch (err) {
      toast.error("Couldn't resend code", err instanceof Error ? err.message : undefined);
    } finally {
      setResending(false);
    }
  };

  const handleSigninSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const v = validateSignin(signinForm);
    setSigninErrors(v);
    if (hasErrors(v)) return;

    setSigninLoading(true);
    setSigninError(null);
    try {
      const session = await signin({ email: signinForm.email.trim(), password: signinForm.password, remember });
      closeAuthModal();
      toast.success(`Welcome back, ${greetingName(session.user.name)}!`);
      // Admins always land in the admin panel, even if they opened sign-in from a student page.
      const staff = session.user.role !== "student";
      if (onSuccess && !staff) {
        onSuccess();
      } else {
        router.replace(afterSignIn(session.user.role, returnUrl));
      }
    } catch (err) {
      setSigninError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setSigninLoading(false);
    }
  };

  const switchToSignin = () => {
    const e = signupForm.email.trim();
    if (e) {
      setSigninForm((s) => ({ ...s, email: e }));
      setInitialEmail(e);
    }
    setEmailExistsFlash(false);
    setSigninError(null);
    setView("signin");
  };

  const switchToSignup = () => {
    const e = signinForm.email.trim();
    if (e) {
      setSignupForm((s) => ({ ...s, email: e }));
    }
    setEmailExistsFlash(false);
    setView("signup");
  };

  const switchToForgot = () => {
    const e = cleanEmail(signinForm.email || initialEmail || "");
    if (e) setForgotEmail(e);
    setForgotStep("email");
    setForgotCode("");
    setForgotPassword("");
    setForgotErrors({});
    setForgotError(null);
    setForgotUnverified(false);
    setView("forgot");
  };

  const handleForgotSend = async (resend = false) => {
    const clean = cleanEmail(forgotEmail);
    const e = emailError(clean);
    setForgotErrors({ email: e });
    if (e) return;

    setForgotLoading(true);
    setForgotError(null);
    try {
      const res = await passwordService.forgot(clean, resend);
      setForgotEmail(res.email || clean);
      setForgotDemoOtp(res.demoOtp ?? null);
      setForgotWait(res.resendAvailableIn);
      if (!resend) setForgotCode("");
      setForgotStep("reset");
      toast.success(resend ? "New reset code sent" : "Reset code sent", `Check ${clean} for your 6-digit code.`);
    } catch (err) {
      if (err instanceof ApiError && (err.code === "account_not_found" || err.code === "email_unverified")) {
        setForgotStep("email");
        setForgotUnverified(err.code === "email_unverified");
        setForgotErrors({ email: err.message });
        setForgotError(null);
      } else {
        setForgotError(err instanceof Error ? err.message : "Couldn't send the reset code.");
      }
    } finally {
      setForgotLoading(false);
    }
  };

  const handleForgotReset = async (e: FormEvent) => {
    e.preventDefault();
    if (forgotStep === "email") {
      await handleForgotSend(false);
      return;
    }

    const v = {
      code: /^\d{6}$/.test(forgotCode) ? undefined : "Enter the 6-digit code from your email.",
      password: passwordError(forgotPassword),
    };
    setForgotErrors(v);
    if (v.code || v.password) return;

    setForgotLoading(true);
    setForgotError(null);
    try {
      const session = await passwordService.reset(forgotEmail.trim(), forgotCode, forgotPassword);
      acceptSession(session, true);
      closeAuthModal();
      toast.success(`Password updated! Welcome back, ${greetingName(session.user.name)}.`);
      const staff = session.user.role !== "student";
      if (onSuccess && !staff) {
        onSuccess();
      } else {
        router.replace(afterSignIn(session.user.role, returnUrl));
      }
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : "Couldn't reset your password.");
    } finally {
      setForgotLoading(false);
    }
  };

  const handleForgotVerifyNow = async () => {
    const clean = cleanEmail(forgotEmail);
    try {
      await resendOtp(clean);
    } catch {
      /* an active code may still be valid */
    }
    setVerificationEmail(clean);
    setOtpCode("");
    setOtpError(null);
    setView("verify");
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeAuthModal}
          className="fixed inset-0 bg-navy-950/60 backdrop-blur-sm transition-opacity"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 16 }}
          transition={{ type: "spring", stiffness: 350, damping: 30 }}
          className="relative z-10 w-full max-w-[620px] overflow-hidden rounded-3xl border border-navy-100 bg-white p-5 sm:p-6 sm:px-8 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Close button */}
          <button
            onClick={closeAuthModal}
            className="absolute right-5 top-5 grid h-8 w-8 place-items-center rounded-full text-navy-400 hover:bg-navy-50 hover:text-navy-700 transition"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>

          {/* Top Brand & Title */}
          <div className="flex items-center gap-3">
            <Logo />
          </div>

          {/* View: VERIFY OTP */}
          {view === "verify" ? (
            <div className="mt-4">
              <div className="text-left">
                <h3 className="font-display text-xl sm:text-[22px] font-bold text-navy-900">Verify your email</h3>
                <p className="mt-0.5 text-xs text-navy-500">
                  We sent a 6-digit verification code to <span className="font-semibold text-navy-800">{verificationEmail}</span>
                </p>
              </div>

              {/* Only the offline demo (sample data) shows its code; real codes go by email only. */}
              {DEMO_MODE && demoOtp && (
                <div className="mt-3 rounded-xl border border-accent-200 bg-accent-50/80 p-2.5 text-xs text-navy-800">
                  <p className="font-semibold text-royal-700">Demo Mode OTP:</p>
                  <p className="mt-0.5 font-mono text-base font-bold tracking-widest text-navy-900">{demoOtp}</p>
                </div>
              )}

              <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-navy-600 mb-2">
                    Enter 6-Digit Code
                  </label>
                  <OtpInput length={6} value={otpCode} onChange={setOtpCode} onComplete={() => {}} disabled={otpLoading} />
                  {otpError && (
                    <p className="mt-2 text-xs font-medium text-danger-600">{otpError}</p>
                  )}
                </div>

                <Button type="submit" variant="accent" className="w-full h-11 font-bold shadow-soft" loading={otpLoading}>
                  Verify &amp; Continue
                </Button>

                <div className="flex items-center justify-between text-xs text-navy-500 pt-1">
                  <button
                    type="button"
                    disabled={cooldown > 0 || resending}
                    onClick={handleResendOtp}
                    className="inline-flex items-center gap-1 font-semibold text-navy-700 hover:text-navy-900 disabled:opacity-50"
                  >
                    <RotateCw className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`} />
                    {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setView("signup")}
                    className="font-medium text-navy-500 hover:underline"
                  >
                    Change email
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <>
              {/* Header titles for signup vs signin */}
              {view === "signup" && (
                <div className="mt-3 text-left">
                  <h3 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-navy-950">
                    Create your account
                  </h3>
                  <p className="mt-0.5 text-xs text-navy-500">
                    Register to get 5 free mock tests and start practicing immediately.
                  </p>
                </div>
              )}

              {view === "signin" && (
                <div className="mt-3 text-left">
                  <h3 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-navy-950">
                    Sign in to your account
                  </h3>
                  <p className="mt-0.5 text-xs text-navy-500">
                    Welcome back! Please enter your credentials to continue.
                  </p>
                </div>
              )}

              {/* View: REGISTER / SIGN UP */}
              {view === "signup" && (
                <div className="mt-4 space-y-3">
                  {/* FLASH MESSAGE: Email already exists in portal */}
                  {emailExistsFlash && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-3.5 shadow-sm"
                    >
                      <div className="flex items-start gap-3">
                        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700">
                          <AlertCircle className="h-5 w-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h4 className="text-sm font-bold text-amber-950">
                            An account with this email already exists
                          </h4>
                          <p className="mt-0.5 text-xs text-amber-900 leading-relaxed">
                            The email address <span className="font-semibold text-navy-950">{signupForm.email}</span> is already registered in our portal. Please sign in to continue.
                          </p>
                          <div className="mt-2.5">
                            <button
                              type="button"
                              onClick={switchToSignin}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-bold text-white shadow-soft hover:bg-navy-800 transition"
                            >
                              Sign In to Continue &rarr;
                            </button>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  <form onSubmit={handleSignupSubmit} noValidate className="space-y-3">
                    {/* Row 1: Full name and Mobile number */}
                    <div className="grid gap-x-3.5 gap-y-3 sm:grid-cols-2">
                      <Field
                        label="Full name"
                        autoComplete="name"
                        icon={<User className="h-4 w-4" />}
                        placeholder="e.g. Aarav Sharma"
                        maxLength={60}
                        value={signupForm.name}
                        onChange={(e) => setSignupForm({ ...signupForm, name: cleanName(e.target.value) })}
                        error={signupTouched.name ? signupErrors.name : undefined}
                      />

                      <Field
                        label="Mobile number"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        icon={<Phone className="h-4 w-4" />}
                        placeholder="10-digit mobile number"
                        value={signupForm.mobile}
                        onChange={(e) => setSignupForm({ ...signupForm, mobile: cleanMobile(e.target.value) })}
                        error={signupTouched.mobile ? signupErrors.mobile : undefined}
                      />
                    </div>

                    {/* Row 2: Email address with inline Verify button / 6-digit OTP box */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <label className="font-semibold text-navy-800">Email address</label>
                        {!isEmailVerified && inlineOtpSent ? (
                          <span className="text-[11px] text-royal-700 font-semibold">
                            Enter the 6-digit code
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="relative flex-1 min-w-0">
                          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-navy-400">
                            <Mail className="h-4 w-4" />
                          </div>
                          <input
                            type="email"
                            inputMode="email"
                            autoComplete="email"
                            disabled={isEmailVerified}
                            value={signupForm.email}
                            onChange={(e) => {
                              setEmailExistsFlash(false);
                              const nextEmail = cleanEmail(e.target.value);
                              setSignupForm((prev) => ({ ...prev, email: nextEmail, password: "" }));
                              if (isEmailVerified) setIsEmailVerified(false);
                              if (inlineOtpSent) setInlineOtpSent(false);
                              setInlineOtpError(null);
                              setCopiedPassword(false);
                            }}
                            onBlur={handleEmailBlur}
                            placeholder="you@example.com"
                            className={cn(
                              "h-11 w-full rounded-xl border bg-white pl-10 pr-3 text-sm text-navy-900 transition focus:outline-none focus:ring-2",
                              signupTouched.email && signupErrors.email ? "border-danger-400 focus:ring-danger-200" : "border-navy-200 focus:border-navy-900 focus:ring-navy-100",
                              isEmailVerified && "bg-emerald-50/50 border-emerald-300 font-medium text-emerald-950",
                            )}
                          />
                        </div>

                        {/* Email Action: Send OTP button OR auto-verifying 6-digit OTP box OR Verified pill */}
                        {isEmailVerified ? (
                          <div className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-700 shadow-xs">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            Verified
                          </div>
                        ) : !inlineOtpSent ? (
                          <button
                            type="button"
                            disabled={!isEmailFormatValid || sendingInlineOtp || emailExistsFlash}
                            onClick={handleSendInlineOtp}
                            className="h-11 shrink-0 rounded-xl bg-accent-400 px-4 text-xs font-bold text-white shadow-soft transition hover:bg-accent-500 disabled:opacity-40 disabled:cursor-not-allowed active:scale-95"
                          >
                            {sendingInlineOtp ? "Sending…" : "Send OTP"}
                          </button>
                        ) : (
                          <div className="relative flex h-11 shrink-0 items-center">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              autoFocus
                              disabled={verifyingInlineOtp}
                              placeholder="6-digit OTP"
                              value={inlineOtpCode}
                              onChange={(e) => {
                                const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                                setInlineOtpCode(val);
                                setInlineOtpError(null);
                                if (val.length === 6) {
                                  void handleVerifyInlineOtp(val);
                                }
                              }}
                              className={cn(
                                "h-11 w-36 rounded-xl border border-accent-300 bg-white px-3 text-center font-mono text-sm font-bold tracking-wider text-navy-900 shadow-sm focus:border-accent-500 focus:outline-none focus:ring-2 focus:ring-accent-200 disabled:opacity-60",
                                verifyingInlineOtp && "pr-8",
                              )}
                            />
                            {verifyingInlineOtp && (
                              <Loader2 className="pointer-events-none absolute right-2 h-4 w-4 animate-spin text-accent-500" aria-label="Verifying" />
                            )}
                          </div>
                        )}
                      </div>

                      {inlineOtpError && (
                        <p className="text-xs text-danger-600 font-semibold">{inlineOtpError}</p>
                      )}

                      {inlineOtpSent && !isEmailVerified && (
                        <div className="flex items-center justify-between text-[11px] text-navy-500 pt-0.5">
                          <span>
                            {DEMO_MODE && inlineDemoOtp ? (
                              <span className="font-semibold text-royal-700">Demo Code: <b className="font-mono text-navy-900">{inlineDemoOtp}</b></span>
                            ) : (
                              "Check your inbox for 6-digit code"
                            )}
                          </span>
                          {inlineCooldown > 0 ? (
                            <span className="text-navy-400">Resend in {inlineCooldown}s</span>
                          ) : (
                            <button
                              type="button"
                              onClick={handleSendInlineOtp}
                              className="font-bold text-royal-700 hover:underline"
                            >
                              Resend code
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Row 3: Auto-generated password shown once email is verified */}
                    {isEmailVerified && signupForm.password && (
                      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-900">
                            <KeyRound className="h-3.5 w-3.5 text-emerald-700" />
                            Auto-generated password
                          </span>
                          <span className="text-[11px] font-medium text-emerald-700">Change anytime from My Profile</span>
                        </div>
                        <div className="mt-2 flex items-center gap-2">
                          <div className="flex h-10 flex-1 items-center rounded-xl border border-emerald-200 bg-white px-3 font-mono text-sm font-bold tracking-wider text-navy-900">
                            {showAutoPassword ? signupForm.password : "•".repeat(signupForm.password.length)}
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowAutoPassword((v) => !v)}
                            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-navy-200 bg-white text-navy-600 transition hover:bg-navy-50 hover:text-navy-900"
                            aria-label={showAutoPassword ? "Hide password" : "Show password"}
                          >
                            {showAutoPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(signupForm.password);
                                setCopiedPassword(true);
                                toast.success("Password copied");
                              } catch {
                                toast.info("Copy your password", signupForm.password);
                              }
                            }}
                            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-navy-200 bg-white px-3 text-xs font-semibold text-navy-700 transition hover:bg-navy-50 hover:text-navy-900"
                          >
                            {copiedPassword ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                            {copiedPassword ? "Copied" : "Copy"}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Invite Code Accordion */}
                    {referral && !showReferral ? (
                      <div className="flex items-center gap-2 rounded-xl border border-dashed border-accent-300 bg-accent-50/70 px-3 py-1.5 text-xs text-navy-700">
                        <Gift className="h-3.5 w-3.5 shrink-0 text-royal-600" />
                        <span>Invite code <b>{referral}</b> applied</span>
                        <button type="button" onClick={() => setShowReferral(true)} className="ml-auto font-bold text-royal-700 hover:underline">
                          Change
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {/* Click opens the code field; click again collapses it. */}
                        <button
                          type="button"
                          onClick={() => setShowReferral((v) => !v)}
                          aria-expanded={showReferral}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-600 hover:text-navy-900"
                        >
                          <Gift className="h-3.5 w-3.5 text-royal-600" /> Have an invite code?
                          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showReferral && "rotate-180")} />
                        </button>
                        {showReferral && (
                          <Field
                            label="Friend's invite code (optional)"
                            icon={<Gift className="h-4 w-4" />}
                            placeholder="e.g. AARAV7K2Q"
                            value={referral}
                            onChange={(e) => setReferral(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16))}
                          />
                        )}
                      </div>
                    )}

                    <Button
                      type="submit"
                      variant="accent"
                      className="w-full h-11 font-bold shadow-soft"
                      loading={signupLoading}
                    >
                      Create Free Account &amp; Start
                    </Button>

                    <div className="pt-2 text-center text-xs text-navy-500 border-t border-navy-100">
                      Already have an account?{" "}
                      <button
                        type="button"
                        onClick={switchToSignin}
                        className="font-bold text-royal-700 hover:text-royal-800 hover:underline"
                      >
                        Sign In
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* View: SIGN IN */}
              {view === "signin" && (
                <div className="mt-4 space-y-3">
                  <form onSubmit={handleSigninSubmit} noValidate className="space-y-3">
                    <Field
                      label="Email address"
                      type="email"
                      autoComplete="email"
                      icon={<Mail className="h-4 w-4" />}
                      placeholder="you@example.com"
                      value={signinForm.email}
                      onChange={(e) => setSigninForm({ ...signinForm, email: cleanEmail(e.target.value) })}
                      error={signinErrors.email}
                    />

                    <PasswordField
                      label="Password"
                      autoComplete="current-password"
                      icon={<Lock className="h-4 w-4" />}
                      placeholder="Your password"
                      value={signinForm.password}
                      onChange={(e) => setSigninForm({ ...signinForm, password: e.target.value })}
                      error={signinErrors.password}
                    />

                    <div className="flex items-center justify-between text-xs">
                      <label className="flex items-center gap-2 text-navy-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={remember}
                          onChange={(e) => setRemember(e.target.checked)}
                          className="h-4 w-4 rounded border-navy-300 text-royal-600 focus:ring-accent-400"
                        />
                        Keep me signed in
                      </label>
                      <button
                        type="button"
                        onClick={switchToForgot}
                        className="font-semibold text-royal-600 hover:underline"
                      >
                        Forgot password?
                      </button>
                    </div>

                    {signinError && (
                      <div className="rounded-xl border border-danger-500/20 bg-danger-50 px-3 py-2 text-xs text-danger-700">
                        {signinError}
                      </div>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full h-11 font-bold shadow-soft"
                      loading={signinLoading}
                    >
                      Sign In &amp; Continue
                    </Button>
                  </form>

                  {/* Demo Accounts */}
                  {DEMO_MODE && (
                    <div className="mt-4 border-t border-navy-100 pt-3">
                      <p className="text-center text-[10px] font-bold uppercase tracking-wider text-navy-400">
                        Quick Demo Accounts
                      </p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {DEMO_ACCOUNTS.map((a) => (
                          <button
                            key={a.email}
                            type="button"
                            disabled={signinLoading}
                            onClick={() => {
                              setSigninForm({ email: a.email, password: a.password });
                            }}
                            className="flex items-center gap-2 rounded-xl border border-navy-100 bg-white p-2 text-left text-xs transition hover:border-accent-400 hover:bg-accent-50/40"
                          >
                            <a.icon className="h-3.5 w-3.5 text-royal-600 shrink-0" />
                            <div className="min-w-0">
                              <p className="font-semibold text-navy-900 truncate text-xs">{a.label}</p>
                              <p className="text-[10px] text-navy-400 truncate">{a.email}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-1.5 text-center text-xs text-navy-500 border-t border-navy-100">
                    New to SkillSphere?{" "}
                    <button type="button" onClick={switchToSignup} className="font-bold text-royal-700 hover:underline">
                      Register for free
                    </button>
                  </div>
                </div>
              )}

              {/* View: FORGOT / RESET PASSWORD */}
              {view === "forgot" && (
                <div className="mt-3">
                  <div className="text-left">
                    <h3 className="font-display text-xl sm:text-[22px] font-bold tracking-tight text-navy-950">
                      {forgotStep === "email" ? "Reset your password" : "Create new password"}
                    </h3>
                    <p className="mt-0.5 text-xs text-navy-500">
                      {forgotStep === "email"
                        ? "Enter your registered email and we'll send a 6-digit verification code."
                        : `Enter the 6-digit code sent to ${forgotEmail} along with your new password.`}
                    </p>
                  </div>

                  <form onSubmit={handleForgotReset} noValidate className="mt-4 space-y-3.5">
                    {forgotStep === "email" ? (
                      <>
                        <Field
                          label="Email address"
                          type="email"
                          autoComplete="email"
                          icon={<Mail className="h-4 w-4" />}
                          placeholder="you@example.com"
                          value={forgotEmail}
                          onChange={(e) => {
                            setForgotEmail(cleanEmail(e.target.value));
                            setForgotErrors({});
                            setForgotError(null);
                            setForgotUnverified(false);
                          }}
                          error={forgotErrors.email}
                        />

                        {forgotUnverified && (
                          <button
                            type="button"
                            onClick={() => void handleForgotVerifyNow()}
                            className="w-full rounded-xl border border-accent-300 bg-accent-50 px-3.5 py-2.5 text-xs font-bold text-navy-900 transition hover:bg-accent-100"
                          >
                            Verify this email now &rarr;
                          </button>
                        )}
                      </>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-3 rounded-xl border border-navy-100 bg-surface px-3.5 py-2.5 text-xs text-navy-600">
                          <span className="min-w-0 truncate">
                            Code sent to <b className="text-navy-900">{forgotEmail}</b>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setForgotStep("email");
                              setForgotError(null);
                              setForgotErrors({});
                            }}
                            className="shrink-0 font-bold text-royal-700 hover:underline"
                          >
                            Change
                          </button>
                        </div>

                        {DEMO_MODE && forgotDemoOtp && (
                          <button
                            type="button"
                            onClick={() => setForgotCode(forgotDemoOtp)}
                            className="w-full rounded-xl border border-accent-200 bg-accent-50/80 p-2.5 text-left text-xs text-navy-800"
                          >
                            <p className="font-semibold text-royal-700">Demo Mode OTP (tap to fill):</p>
                            <p className="mt-0.5 font-mono text-base font-bold tracking-widest text-navy-900">{forgotDemoOtp}</p>
                          </button>
                        )}

                        <div>
                          <div className="mb-2 flex items-center justify-between text-xs">
                            <label className="font-semibold uppercase tracking-wider text-navy-600">
                              Enter 6-Digit Code
                            </label>
                            {forgotWait > 0 ? (
                              <span className="text-[11px] font-medium text-navy-400">Resend in {forgotWait}s</span>
                            ) : (
                              <button
                                type="button"
                                disabled={forgotLoading}
                                onClick={() => void handleForgotSend(true)}
                                className="inline-flex items-center gap-1 font-bold text-royal-700 hover:underline disabled:opacity-50"
                              >
                                <RotateCw className="h-3 w-3" /> Resend code
                              </button>
                            )}
                          </div>
                          <OtpInput
                            length={6}
                            value={forgotCode}
                            onChange={(v) => {
                              setForgotCode(v);
                              if (forgotErrors.code) setForgotErrors((er) => ({ ...er, code: undefined }));
                            }}
                            disabled={forgotLoading}
                          />
                          {forgotErrors.code && (
                            <p className="mt-1.5 text-xs font-medium text-danger-600">{forgotErrors.code}</p>
                          )}
                        </div>

                        <div>
                          <PasswordField
                            label="New password"
                            autoComplete="new-password"
                            icon={<Lock className="h-4 w-4" />}
                            placeholder="At least 8 characters, letters and numbers"
                            value={forgotPassword}
                            onChange={(e) => {
                              setForgotPassword(e.target.value);
                              if (forgotErrors.password) setForgotErrors((er) => ({ ...er, password: undefined }));
                            }}
                            error={forgotErrors.password}
                          />
                          <PasswordStrength password={forgotPassword} />
                        </div>
                      </>
                    )}

                    {forgotError && (
                      <div role="alert" className="rounded-xl border border-danger-500/20 bg-danger-50 px-3 py-2 text-xs text-danger-700">
                        {forgotError}
                      </div>
                    )}

                    <Button
                      type="submit"
                      variant="primary"
                      className="w-full h-11 font-bold shadow-soft"
                      loading={forgotLoading}
                    >
                      {forgotStep === "email" ? "Send Reset Code" : "Reset Password & Sign In"}
                    </Button>

                    <div className="border-t border-navy-100 pt-2.5 text-center text-xs text-navy-500">
                      <button
                        type="button"
                        onClick={() => {
                          if (forgotEmail) setSigninForm((s) => ({ ...s, email: forgotEmail }));
                          setSigninError(null);
                          setView("signin");
                        }}
                        className="inline-flex items-center gap-1.5 font-bold text-royal-700 hover:underline"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
