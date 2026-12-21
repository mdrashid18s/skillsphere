"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import type { AuthSession, Profile, SigninPayload, User } from "@/types/auth";
import * as authApi from "@/services/auth.service";
import { tokenStore } from "@/services/http";
import { ApiError } from "@/types/api";
import { readJSON, removeKey, writeJSON } from "@/utils/storage";
import { setAreaCookie, setSignedInCookie } from "@/utils/area";

type Status = "loading" | "authenticated" | "guest";

/**
 * The signed-in user and profile from the last check, kept beside the token (never the token itself).
 * On a refresh the page opens at once with them, instead of "Checking your session…", while the API
 * confirms the session in the background (a 401 still signs out at once).
 */
const SESSION_KEY = "ss_session";
type CachedSession = { user: User; profile: Profile | null };
const readCachedSession = (): CachedSession | null => readJSON<CachedSession | null>(SESSION_KEY, null) ?? readJSON<CachedSession | null>(SESSION_KEY, null, "session");
const clearCachedSession = () => {
  removeKey(SESSION_KEY);
  removeKey(SESSION_KEY, "session");
};
/** Kept in the same place as the token: localStorage when "remember me", otherwise this tab only. */
const writeCachedSession = (s: CachedSession) => writeJSON(SESSION_KEY, s, readJSON<string | null>("ss_token", null) ? "local" : "session");

// Runs before the first paint in the browser (no flash of the loader); a plain effect on the server.
const useBeforePaint = typeof window !== "undefined" ? useLayoutEffect : useEffect;

interface AuthState {
  status: Status;
  user: User | null;
  profile: Profile | null;
  signin: (p: SigninPayload) => Promise<AuthSession>;
  /** Store a session obtained elsewhere (e.g. after email verification). */
  acceptSession: (s: AuthSession, remember?: boolean) => void;
  signout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateProfile: (patch: authApi.ProfileUpdate) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const apply = useCallback((s: AuthSession | null) => {
    setUser(s?.user ?? null);
    setProfile(s?.profile ?? null);
    setStatus(s ? "authenticated" : "guest");
    if (s?.user) writeCachedSession({ user: s.user, profile: s.profile ?? null });
    else clearCachedSession();
    // Which screens /dashboard shows (admin panel or student portal); the URL never carries the role.
    setAreaCookie(s?.user.role ?? null);
    setSignedInCookie(!!s);
  }, []);

  const refresh = useCallback(async () => {
    const token = tokenStore.get();
    if (!token) return apply(null);
    // Only a 401 means the session is over. A slow or unreachable API (timeout, restart, Wi-Fi drop)
    // must not sign the student out: keep the token and try again up to 3 attempts.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const session = await authApi.me();
        // Signed in again (or out) while this was on its way: the newer state stays.
        if (tokenStore.get() === token) apply(session);
        return;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          const now = tokenStore.get();
          if (now && now !== token) return;
          tokenStore.clear();
          apply(null);
          return;
        }
        if (attempt === 2) {
          // Keep whatever session or clear if failed completely
          break;
        }
        await new Promise((r) => setTimeout(r, Math.min(5_000, 1000 * (attempt + 1))));
      }
    }
  }, [apply]);

  // Open straight away with the last known session (if there is a token), then confirm it with the API.
  useBeforePaint(() => {
    const cached = tokenStore.get() ? readCachedSession() : null;
    if (cached?.user) {
      setUser(cached.user);
      setProfile(cached.profile);
      setStatus("authenticated");
      setAreaCookie(cached.user.role);
      setSignedInCookie(true);
    } else if (!tokenStore.get()) {
      setAreaCookie(null);
      setSignedInCookie(false);
    }
    void refresh();
  }, [refresh]);

  const acceptSession = useCallback(
    (s: AuthSession, remember = true) => {
      tokenStore.set(s.token, remember);
      apply(s);
    },
    [apply],
  );

  const signin = useCallback(
    async (p: SigninPayload) => {
      const s = await authApi.signin(p);
      if ("twoFactor" in s) throw new authApi.TwoFactorRequired(s.challenge);
      acceptSession(s, p.remember);
      return s;
    },
    [acceptSession],
  );

  const signout = useCallback(async () => {
    try {
      await authApi.signout();
    } finally {
      tokenStore.clear();
      apply(null);
    }
  }, [apply]);

  const updateProfile = useCallback(
    async (patch: authApi.ProfileUpdate) => {
      const s = await authApi.updateProfile(patch);
      apply(s);
    },
    [apply],
  );

  const value = useMemo(() => ({ status, user, profile, signin, acceptSession, signout, refresh, updateProfile }), [status, user, profile, signin, acceptSession, signout, refresh, updateProfile]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

const notAvailable = () => Promise.reject(new Error("Sign in to continue."));

/** Outside any area (public landing page) everyone is a guest. */
const GUEST: AuthState = {
  status: "guest",
  user: null,
  profile: null,
  signin: notAvailable,
  acceptSession: () => undefined,
  signout: () => Promise.resolve(),
  refresh: () => Promise.resolve(),
  updateProfile: notAvailable,
};

export function useAuth(): AuthState {
  return useContext(AuthContext) ?? GUEST;
}
