"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { AuthSession, Profile, SigninPayload, User } from "@/types/auth";
import * as authApi from "@/services/auth.service";
import { tokenStore } from "@/services/http";
import { ApiError } from "@/types/api";

type Status = "loading" | "authenticated" | "guest";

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
  }, []);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) return apply(null);
    // Only a 401 means the session is over. A slow or unreachable API (timeout, restart, Wi-Fi drop)
    // must not sign the student out: keep the token and try again up to 3 attempts.
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        apply(await authApi.me());
        return;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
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

  useEffect(() => {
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
