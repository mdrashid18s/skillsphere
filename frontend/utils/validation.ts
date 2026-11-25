export type FieldErrors<T> = Partial<Record<keyof T, string>>;

/** name@domain.tld — letters, digits and . _ % + - before @; a real top-level domain after the last dot. */
export const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
/** Indian mobile: exactly 10 digits starting 6–9 (no +91, spaces or symbols). */
export const MOBILE_RE = /^[6-9]\d{9}$/;
/** Names: letters (any language) and single spaces only — no digits, @ or other symbols. */
export const NAME_RE = /^\p{L}+( \p{L}+)*$/u;

/* ------------------------------------------------------------------ input filters
 * Applied on every keystroke so a disallowed character never appears in the field. */

/** Keep letters and spaces; collapse double spaces; no leading space. */
export const cleanName = (v: string) => v.replace(/[^\p{L} ]/gu, "").replace(/ {2,}/g, " ").replace(/^ /, "").slice(0, 60);
/** Digits only, max 10. */
export const cleanMobile = (v: string) => v.replace(/\D/g, "").slice(0, 10);
/** No spaces in an email; lower-case. */
export const cleanEmail = (v: string) => v.replace(/\s/g, "").toLowerCase().slice(0, 120);

/* ------------------------------------------------------------------ single-field checks */

export function nameError(v: string): string | undefined {
  const n = v.trim();
  if (!n) return "Please enter your full name.";
  if (!NAME_RE.test(n)) return "Use letters and spaces only — no numbers or symbols.";
  if (n.replace(/ /g, "").length < 2) return "Name is too short.";
  return undefined;
}

export function mobileError(v: string): string | undefined {
  if (!v) return "Please enter your mobile number.";
  if (!/^\d+$/.test(v)) return "Use digits only.";
  if (v.length !== 10) return "Mobile number must be exactly 10 digits.";
  if (!MOBILE_RE.test(v)) return "Enter a valid Indian mobile number (starts with 6, 7, 8 or 9).";
  return undefined;
}

export function emailError(v: string): string | undefined {
  const e = v.trim();
  if (!e) return "Please enter your email address.";
  if (!EMAIL_RE.test(e)) return "Enter a valid email, e.g. name@example.com.";
  return undefined;
}

export function passwordError(v: string): string | undefined {
  if (!v) return "Please create a password.";
  if (v.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(v) || !/\d/.test(v)) return "Include at least one letter and one number.";
  return undefined;
}

/** Place names (city): letters, spaces, dots and hyphens. */
export function cityError(v: string): string | undefined {
  if (!v.trim()) return undefined;
  if (!/^\p{L}+([ .-]\p{L}+)*\.?$/u.test(v.trim())) return "Use letters only — no numbers or symbols.";
  return undefined;
}

/** Latest date of birth we accept: exactly 2 years before today (no future dates, nothing more recent). */
export function maxBirthDate(today = new Date()): string {
  const d = new Date(today.getFullYear() - 2, today.getMonth(), today.getDate());
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const MIN_BIRTH_DATE = "1940-01-01";

export function birthDateError(v: string): string | undefined {
  if (!v) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) return "Enter a valid date.";
  if (v > new Date().toISOString().slice(0, 10)) return "Date of birth can't be in the future.";
  if (v > maxBirthDate()) return "Date of birth must be at least 2 years ago.";
  if (v < MIN_BIRTH_DATE) return "Enter a valid date of birth.";
  return undefined;
}

export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw) && pw.length >= 10) score++;
  const labels = ["Too weak", "Weak", "Fair", "Good", "Strong"] as const;
  return { score: score as 0 | 1 | 2 | 3 | 4, label: labels[score] ?? "Too weak" };
}

/* ------------------------------------------------------------------ forms */

/** Sign-up asks only for name, mobile, email and password. */
export interface SignupForm {
  name: string;
  mobile: string;
  email: string;
  password: string;
}

export function validateSignup(f: SignupForm): FieldErrors<SignupForm> {
  return { name: nameError(f.name), mobile: mobileError(f.mobile), email: emailError(f.email), password: passwordError(f.password) };
}

export interface SigninForm {
  email: string;
  password: string;
}

export function validateSignin(f: SigninForm): FieldErrors<SigninForm> {
  return { email: emailError(f.email), password: f.password ? undefined : "Enter your password." };
}

export function hasErrors(e: object): boolean {
  return Object.values(e).some(Boolean);
}
