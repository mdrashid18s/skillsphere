"use client";

import { motion } from "framer-motion";

/** Animated success checkmark used after email verification. */
export function SuccessCheck({ size = 96 }: { size?: number }) {
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <motion.span className="absolute inset-0 rounded-full bg-success-500/15" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.4, 1.25, 1], opacity: [0, 1, 1] }} transition={{ duration: 0.7 }} />
      <motion.span className="absolute inset-0 rounded-full border-2 border-success-500/30" initial={{ scale: 1, opacity: 0.8 }} animate={{ scale: 1.7, opacity: 0 }} transition={{ duration: 1.2, delay: 0.4, repeat: 1 }} />
      <svg viewBox="0 0 52 52" width={size * 0.62} height={size * 0.62} aria-hidden>
        <motion.circle cx="26" cy="26" r="24" fill="#10b981" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.1 }} style={{ originX: "50%", originY: "50%" }} />
        <motion.path d="M15 27 l7 7 l15 -16" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.45, ease: "easeOut" }} />
      </svg>
    </div>
  );
}
