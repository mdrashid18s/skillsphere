"use client";

import { Suspense, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { ToastProvider } from "@/contexts/ToastContext";
import { PageSearchProvider } from "@/contexts/PageSearchContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { PreferencesProvider } from "@/contexts/PreferencesContext";
import { ConfirmProvider } from "@/contexts/ConfirmContext";
import { AuthModalProvider } from "@/contexts/AuthModalContext";
import { CartProvider } from "@/contexts/CartContext";
import { AuthModal } from "@/components/auth/AuthModal";
import { AuthQueryOpener } from "@/components/auth/AuthQueryOpener";
import { AutoTranslate } from "@/components/common/AutoTranslate";
import { ActivityTracker } from "@/components/common/ActivityTracker";
import { NavigationLoader } from "@/components/common/NavigationLoader";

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
              <CartProvider>
                <PageSearchProvider>
                  <AuthModalProvider>
                    {children}
                    <NavigationLoader />
                    <AuthModal />
                    {/* Opens the sign-in / sign-up pop-up from ?auth= links (useSearchParams needs a Suspense boundary). */}
                    <Suspense fallback={null}>
                      <AuthQueryOpener />
                    </Suspense>
                  </AuthModalProvider>
                </PageSearchProvider>
              </CartProvider>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </PreferencesProvider>
    </MotionConfig>
  );
}
