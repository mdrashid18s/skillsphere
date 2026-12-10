import type { AuthSession, Profile, SigninPayload, SignupPayload, SignupResponse, User } from "@/types/auth";
import { DEMO_MODE } from "@/utils/config";
import { http } from "./http";
import { demoAuth } from "./demo/api";

export type ProfileUpdate = Partial<Pick<User, "name" | "mobile">> & Partial<Omit<Profile, "userId" | "testsCompleted">>;

/** POST /auth/signup → creates an unverified user and emails a 6-digit OTP. */
export function signup(payload: SignupPayload): Promise<SignupResponse> {
  if (DEMO_MODE) return demoAuth.signup(payload);
  return http.post<SignupResponse>("/auth/signup", {
    name: payload.name,
    mobile: payload.mobile,
    email: payload.email,
    password: payload.password,
    password_confirmation: payload.passwordConfirmation,
    auto_password: payload.autoPassword ? true : undefined,
    previous_email: payload.previousEmail,
    referral_code: payload.referralCode || undefined,
  });
}

/** GET /auth/check-email?email=... → checks if verified account already exists */
export function checkEmailExists(email: string): Promise<{ exists: boolean; email: string }> {
  if (DEMO_MODE) return Promise.resolve({ exists: false, email });
  return http.get<{ exists: boolean; email: string }>(`/auth/check-email?email=${encodeURIComponent(email)}`);
}

/** POST /auth/email/send-otp → issues OTP for inline email verification */
export function sendEmailOtp(email: string): Promise<SignupResponse> {
  if (DEMO_MODE) return Promise.resolve({ email, resendAvailableIn: 30, demoOtp: "123456" });
  return http.post<SignupResponse>("/auth/email/send-otp", { email }, { timeout: 45000 });
}

/** POST /auth/email/verify-code → verifies the OTP without creating a session */
export function verifyEmailCode(email: string, code: string): Promise<{ verified: boolean; email: string }> {
  if (DEMO_MODE) return Promise.resolve({ verified: true, email });
  return http.post<{ verified: boolean; email: string }>("/auth/email/verify-code", { email, code });
}

/** POST /auth/email/verify → verifies OTP, creates the profile, returns a Sanctum token. */
export function verifyEmail(email: string, code: string): Promise<AuthSession> {
  if (DEMO_MODE) return demoAuth.verifyEmail(email, code);
  return http.post<AuthSession>("/auth/email/verify", { email, code });
}

/** POST /auth/email/resend (throttled server-side). */
export function resendOtp(email: string): Promise<SignupResponse> {
  if (DEMO_MODE) return demoAuth.resendOtp(email);
  return http.post<SignupResponse>("/auth/email/resend", { email }, { timeout: 45000 });
}

/** Password was right but the account uses 2-step sign-in: send the authenticator code with this challenge. */
export interface TwoFactorChallenge {
  twoFactor: true;
  challenge: string;
}

/** POST /auth/signin */
export function signin(payload: SigninPayload): Promise<AuthSession | TwoFactorChallenge> {
  if (DEMO_MODE) return demoAuth.signin(payload);
  return http.post<AuthSession | TwoFactorChallenge>("/auth/signin", payload);
}

/** POST /auth/2fa/verify → the session. */
export function verifyTwoFactor(challenge: string, code: string): Promise<AuthSession> {
  return http.post<AuthSession>("/auth/2fa/verify", { challenge, code });
}

/** Staff 2-step sign-in set-up (Account page). */
export const twoFactorApi = {
  setup: (): Promise<{ secret: string; otpauthUrl: string }> => http.post("/auth/2fa/setup"),
  confirm: (code: string): Promise<{ enabled: boolean }> => http.post("/auth/2fa/confirm", { code }),
  disable: (password: string, code: string): Promise<{ enabled: boolean }> => http.post("/auth/2fa/disable", { password, code }),
};

/** Thrown by AuthContext.signin when the authenticator code is still needed. */
export class TwoFactorRequired extends Error {
  constructor(readonly challenge: string) {
    super("Enter the 6-digit code from your authenticator app.");
    this.name = "TwoFactorRequired";
  }
}

/** GET /auth/me */
export function me(): Promise<AuthSession> {
  if (DEMO_MODE) return demoAuth.me();
  return http.get<AuthSession>("/auth/me");
}

/** POST /auth/signout – revokes the current token. */
export function signout(): Promise<void> {
  if (DEMO_MODE) return demoAuth.signout();
  return http.post<void>("/auth/signout");
}

/** PATCH /profile */
export function updateProfile(patch: ProfileUpdate): Promise<AuthSession> {
  if (DEMO_MODE) return demoAuth.updateProfile(patch);
  return http.patch<AuthSession>("/profile", patch);
}
