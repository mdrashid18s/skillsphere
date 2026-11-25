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
    previous_email: payload.previousEmail,
  });
}

/** POST /auth/email/verify → verifies OTP, creates the profile, returns a Sanctum token. */
export function verifyEmail(email: string, code: string): Promise<AuthSession> {
  if (DEMO_MODE) return demoAuth.verifyEmail(email, code);
  return http.post<AuthSession>("/auth/email/verify", { email, code });
}

/** POST /auth/email/resend (throttled server-side). */
export function resendOtp(email: string): Promise<SignupResponse> {
  if (DEMO_MODE) return demoAuth.resendOtp(email);
  return http.post<SignupResponse>("/auth/email/resend", { email });
}

/** POST /auth/signin */
export function signin(payload: SigninPayload): Promise<AuthSession> {
  if (DEMO_MODE) return demoAuth.signin(payload);
  return http.post<AuthSession>("/auth/signin", payload);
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
