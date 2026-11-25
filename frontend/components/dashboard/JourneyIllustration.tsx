"use client";

import { motion } from "framer-motion";

/** Abstract "learning path" illustration: a rising path with milestones. Decorative. */
export function JourneyIllustration({ className }: { className?: string }) {
  const nodes = [
    { x: 40, y: 170, r: 9, c: "#C9A24D" },
    { x: 130, y: 128, r: 10, c: "#5b6679" },
    { x: 215, y: 140, r: 11, c: "#3a4458" },
    { x: 300, y: 82, r: 12, c: "#18202F" },
    { x: 380, y: 40, r: 16, c: "#C9A24D" },
  ];
  return (
    <svg viewBox="0 0 420 210" className={className} aria-hidden>
      <defs>
        <linearGradient id="jp" x1="0" x2="1">
          <stop offset="0" stopColor="#C9A24D" />
          <stop offset="0.6" stopColor="#18202F" />
          <stop offset="1" stopColor="#C9A24D" />
        </linearGradient>
      </defs>
      <motion.path
        d="M40 170 C 80 150, 100 120, 130 128 S 190 160, 215 140 S 260 90, 300 82 S 350 60, 380 40"
        fill="none"
        stroke="url(#jp)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="1 0"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 1.8, ease: "easeInOut", delay: 0.3 }}
      />
      {nodes.map((n, i) => (
        <motion.g key={i} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.5 + i * 0.3, type: "spring", stiffness: 300, damping: 16 }} style={{ originX: `${n.x}px`, originY: `${n.y}px` }}>
          <circle cx={n.x} cy={n.y} r={n.r + 7} fill={n.c} opacity="0.15" />
          <circle cx={n.x} cy={n.y} r={n.r} fill="#fff" stroke={n.c} strokeWidth="3" />
          {i === nodes.length - 1 && <path d={`M${n.x - 6} ${n.y} l4 4 l8 -9`} fill="none" stroke={n.c} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />}
        </motion.g>
      ))}
      <motion.g initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.1 }}>
        <rect x="318" y="96" width="88" height="30" rx="10" fill="#fff" stroke="#e8ebf1" />
        <text x="362" y="115" textAnchor="middle" fontSize="12" fontWeight="600" fill="#18202F">
          Mastery
        </text>
      </motion.g>
    </svg>
  );
}
