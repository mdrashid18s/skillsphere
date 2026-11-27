/** super_admin runs the platform; content_manager edits the catalog and question bank. */
export type UserRole = "student" | "content_manager" | "super_admin";

export interface User {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  emailVerifiedAt: string | null;
  /** Staff: 2-step sign-in (authenticator app) is on. */
  twoFactorEnabled?: boolean;
  createdAt: string;
}

export interface Profile {
  userId: string;
  avatarUrl: string | null;
  currentClass: number | null;
  board: string | null;
  targetExam: string | null;
  city: string | null;
  /** YYYY-MM-DD */
  dateOfBirth?: string | null;
  /** Settings: email the result after each test (default on). */
  notifyResults?: boolean;
  /** Settings: Monday progress digest (default off). */
  notifyWeekly?: boolean;
  testsCompleted: number;
}

export interface SignupPayload {
  name: string;
  mobile: string;
  email: string;
  password: string;
  passwordConfirmation: string;
  /** Email used on the previous attempt (wrong email corrected) — that unverified account is replaced. */
  previousEmail?: string;
  /** A friend's invite code (both get extra free tests after verification). */
  referralCode?: string;
}

export interface SigninPayload {
  email: string;
  password: string;
  remember: boolean;
}

export interface SignupResponse {
  email: string;
  /** Seconds until the user may request another OTP. */
  resendAvailableIn: number;
  /** Demo mode only – real API never returns the code. */
  demoOtp?: string;
  /** Pre-verified email signup result */
  verified?: boolean;
  session?: AuthSession;
}

export interface AuthSession {
  token: string;
  user: User;
  profile: Profile;
}
