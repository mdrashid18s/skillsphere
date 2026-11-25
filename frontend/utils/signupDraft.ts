import { readJSON, removeKey, writeJSON } from "./storage";

/**
 * What the student typed on the sign-up form, so "Wrong email? Edit details" on the
 * verification screen brings them back to a filled-in form.
 * Name, mobile and email live in sessionStorage (this tab only); the password is kept
 * in memory only and is never written to storage.
 */
export interface SignupDraft {
  name: string;
  mobile: string;
  email: string;
}

const KEY = "ss_signup_draft";
let draftPassword = "";

export const signupDraft = {
  save(d: SignupDraft & { password: string }) {
    writeJSON(KEY, { name: d.name, mobile: d.mobile, email: d.email }, "session");
    draftPassword = d.password;
  },
  load(): (SignupDraft & { password: string }) | null {
    const d = readJSON<SignupDraft | null>(KEY, null, "session");
    return d ? { ...d, password: draftPassword } : null;
  },
  clear() {
    removeKey(KEY, "session");
    draftPassword = "";
  },
};
