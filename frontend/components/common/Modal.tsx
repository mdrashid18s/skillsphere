"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/utils/cn";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Prevent closing by backdrop/Escape (e.g. while submitting). */
  locked?: boolean;
  /** A small control beside the title (e.g. "Reset" in a filter sheet). */
  action?: ReactNode;
  /** Phones: a grab bar on top, so it reads as a bottom sheet. */
  handle?: boolean;
}

export function Modal({ open, onClose, title, description, children, footer, size = "md", locked, action, handle }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement;
    const t = setTimeout(() => panel.current?.querySelector<HTMLElement>("[data-autofocus],button,input,select,textarea")?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !locked) onClose();
      if (e.key === "Tab" && panel.current) {
        const f = panel.current.querySelectorAll<HTMLElement>("button:not([disabled]),input,select,textarea,a[href],[tabindex]:not([tabindex='-1'])");
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      lastFocus.current?.focus?.();
    };
  }, [open, locked, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-6">
          <motion.div className="absolute inset-0 bg-navy-950/40 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => !locked && onClose()} />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title"
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className={cn(
              // Title and buttons stay in view; long content scrolls inside. dvh: the phone's visible height.
              "relative flex max-h-[92vh] w-full min-w-0 flex-col rounded-t-3xl bg-white shadow-2xl supports-[height:100dvh]:max-h-[92dvh] sm:rounded-3xl",
              size === "sm" && "sm:max-w-md",
              size === "md" && "sm:max-w-lg",
              size === "lg" && "sm:max-w-3xl",
            )}
          >
            {handle && <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-navy-200 sm:hidden" />}
            <div className={cn("flex shrink-0 items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-4", handle && "max-sm:pt-2.5")}>
              <div className="min-w-0">
                <h2 id="modal-title" className="break-words font-display text-lg font-semibold text-navy-900">
                  {title}
                </h2>
                {description && <div className="mt-0.5 break-words text-sm text-navy-500">{description}</div>}
              </div>
              {action && <div className="ml-auto shrink-0 self-center">{action}</div>}
              {!locked && (
                <button onClick={onClose} className="-mr-1 shrink-0 rounded-lg p-1.5 text-navy-400 hover:bg-navy-50 hover:text-navy-700" aria-label="Close dialog">
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>
            {children && <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-5 sm:py-3.5">{children}</div>}
            {footer && <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-navy-100 px-4 py-2.5 sm:flex-row sm:justify-end sm:px-5 sm:py-3">{footer}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
