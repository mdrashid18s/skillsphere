"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { ToastProvider } from "@/contexts/ToastContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { PreferencesProvider } from "@/contexts/PreferencesContext";
import { ConfirmProvider } from "@/contexts/ConfirmContext";
import { AuthModalProvider } from "@/contexts/AuthModalContext";
import { AuthModal } from "@/components/auth/AuthModal";
import { AutoTranslate } from "@/components/common/AutoTranslate";
import { ActivityTracker } from "@/components/common/ActivityTracker";

/** App-wide providers: language + text size, toasts, confirm popups and one session for the whole site. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <PreferencesProvider>
        <AutoTranslate />
        <ActivityTracker />
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              <AuthModalProvider>
                {children}
                <AuthModal />
              </AuthModalProvider>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </PreferencesProvider>
    </MotionConfig>
  );
}
