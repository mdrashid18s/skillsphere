/** super_admin runs the platform; content_manager edits the catalog and question bank. */
export type UserRole = "student" | "content_manager" | "super_admin";
export type SubjectLevel = "weak" | "average" | "expert";

export interface User {
  id: string;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  emailVerifiedAt: string | null;
  hasAutoPassword?: boolean;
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
  /** The course switched to in My Profile: "class" or "exam" (null: picked automatically). */
  activeTrack?: "class" | "exam" | null;
  /** Onboarding self-assessment per subject ID, used by the adaptive engine until personal test stats build up. */
  subjectLevels?: Record<string, SubjectLevel>;
  city: string | null;
  /** YYYY-MM-DD */
  dateOfBirth?: string | null;
  /** Settings: email the result after each test (default on). */
  notifyResults?: boolean;
  /** Settings: Monday progress digest (default off). */
  notifyWeekly?: boolean;
  /** Settings: email reminder before a practice streak expires (default on). */
  notifyStreak?: boolean;
  /** Parent / guardian. The super admin sends the progress report PDF to this WhatsApp number. */
  parentName?: string | null;
  parentMobile?: string | null;
  parentEmail?: string | null;
  testsCompleted: number;
}

export interface SignupPayload {
  name: string;
  mobile: string;
  email: string;
  password: string;
  passwordConfirmation: string;
  autoPassword?: boolean;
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
