"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, HelpCircle, LogOut } from "lucide-react";
import { Button } from "@/components/common/Button";
import { usePrefs } from "./PreferencesContext";

export interface ConfirmOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger = red button (delete, suspend, sign out…); primary = navy. */
  tone?: "primary" | "danger";
  icon?: "question" | "warning" | "signout";
}

type Ask = (o: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<Ask>(() => Promise.resolve(true));

/** `const confirm = useConfirm(); if (!(await confirm({ title: "…" }))) return;` */
export function useConfirm(): Ask {
  return useContext(ConfirmContext);
}

/** One confirmation popup for the whole app (replaces window.confirm). */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const { t } = usePrefs();
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const ask = useCallback<Ask>((o) => {
    resolver.current?.(false);
    setOpts(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const close = useCallback((v: boolean) => {
    resolver.current?.(v);
    resolver.current = null;
    setOpts(null);
  }, []);

  useEffect(() => {
    if (!opts) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    window.addEventListener("keydown", onKey);
    const id = setTimeout(() => okRef.current?.focus(), 30);
    return () => {
      window.removeEventListener("keydown", onKey);
      clearTimeout(id);
    };
  }, [opts, close]);

  const Icon = opts?.icon === "signout" ? LogOut : opts?.icon === "warning" || opts?.tone === "danger" ? AlertTriangle : HelpCircle;

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {opts && (
              <motion.div className="fixed inset-0 z-[200] flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <button aria-label={opts.cancelLabel ?? t("confirm.cancel")} className="absolute inset-0 cursor-default bg-navy-950/60 backdrop-blur-[2px]" onClick={() => close(false)} />
                <motion.div
                  role="alertdialog"
                  aria-modal="true"
                  aria-label={opts.title}
                  initial={{ opacity: 0, y: 14, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.98 }}
                  transition={{ duration: 0.18, ease: "easeOut" }}
                  className="relative w-full max-w-[420px] rounded-2xl bg-white p-6 text-navy-900 shadow-[0_30px_70px_-20px_rgba(0,0,0,0.5)]"
                >
                  <div className="flex gap-4">
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${opts.tone === "danger" ? "bg-danger-50 text-danger-600" : "bg-navy-900 text-accent-300"}`}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-display text-lg font-bold leading-snug text-navy-900">{opts.title}</h2>
                      {opts.message && <div className="mt-1.5 text-sm leading-relaxed text-navy-500">{opts.message}</div>}
                    </div>
                  </div>
                  <div className="mt-6 flex justify-end gap-2">
                    <Button variant="ghost" onClick={() => close(false)}>
                      {opts.cancelLabel ?? t("confirm.cancel")}
                    </Button>
                    <Button ref={okRef} variant={opts.tone === "danger" ? "danger" : "primary"} onClick={() => close(true)}>
                      {opts.confirmLabel ?? "OK"}
                    </Button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </ConfirmContext.Provider>
  );
}
