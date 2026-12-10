"use client";

import { createContext, useContext, useState, useCallback, type ReactNode } from "react";

export type AuthModalView = "signup" | "signin" | "verify" | "forgot";

export interface AuthModalOptions {
  view?: AuthModalView;
  returnUrl?: string;
  email?: string;
  referralCode?: string;
  onSuccess?: () => void;
}

interface AuthModalContextType {
  isOpen: boolean;
  view: AuthModalView;
  returnUrl: string | null;
  initialEmail: string;
  referralCode: string;
  onSuccess: (() => void) | null;
  openAuthModal: (options?: AuthModalOptions) => void;
  closeAuthModal: () => void;
  setView: (view: AuthModalView) => void;
  setInitialEmail: (email: string) => void;
}

const AuthModalContext = createContext<AuthModalContextType | undefined>(undefined);

export function AuthModalProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<AuthModalView>("signup");
  const [returnUrl, setReturnUrl] = useState<string | null>(null);
  const [initialEmail, setInitialEmail] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [onSuccessCallback, setOnSuccessCallback] = useState<(() => void) | null>(null);

  const openAuthModal = useCallback((options?: AuthModalOptions) => {
    if (options?.view) setView(options.view);
    else setView("signup");

    if (options?.returnUrl !== undefined) setReturnUrl(options.returnUrl);
    else setReturnUrl(null);

    if (options?.email) setInitialEmail(options.email);
    if (options?.referralCode) setReferralCode(options.referralCode);
    if (options?.onSuccess) setOnSuccessCallback(() => options.onSuccess!);
    else setOnSuccessCallback(null);

    setIsOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setIsOpen(false);
  }, []);

  return (
    <AuthModalContext.Provider
      value={{
        isOpen,
        view,
        returnUrl,
        initialEmail,
        referralCode,
        onSuccess: onSuccessCallback,
        openAuthModal,
        closeAuthModal,
        setView,
        setInitialEmail,
      }}
    >
      {children}
    </AuthModalContext.Provider>
  );
}

export function useAuthModal(): AuthModalContextType {
  const ctx = useContext(AuthModalContext);
  if (!ctx) {
    throw new Error("useAuthModal must be used within an AuthModalProvider");
  }
  return ctx;
}
