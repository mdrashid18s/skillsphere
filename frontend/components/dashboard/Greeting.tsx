"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { CloudSun, Moon, Sun, Sunset } from "lucide-react";
import { greetingName } from "@/utils/format";
import { usePrefs } from "@/contexts/PreferencesContext";

/** Morning 5–12, afternoon 12–17, evening 17–21, night 21–5. */
export function timeOfDay(d = new Date()) {
  const h = d.getHours();
  if (h >= 5 && h < 12) return { label: "Good morning", key: "greet.morning" as const, icon: Sun };
  if (h >= 12 && h < 17) return { label: "Good afternoon", key: "greet.afternoon" as const, icon: CloudSun };
  if (h >= 17 && h < 21) return { label: "Good evening", key: "greet.evening" as const, icon: Sunset };
  return { label: "Good night", key: "greet.night" as const, icon: Moon };
}

interface Props {
  name: string;
  /** Small line above the name, e.g. "Welcome back". */
  welcome?: string;
  subtitle?: ReactNode;
  /** Right-hand action (use a `variant="accent"` button: the banner is dark). */
  action?: ReactNode;
  /** Chips shown under the subtitle (use GreetingChip). */
  chips?: ReactNode;
}

/** Dashboard welcome banner: dark navy panel, time-of-day pill, gold name, chips and one main action. */
export function Greeting({ name, welcome, subtitle, action, chips }: Props) {
  const { t: tr, locale } = usePrefs();
  const t = timeOfDay();
  const first = greetingName(name) || "there";
  const today = new Date().toLocaleDateString(locale === "hi" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "long" });

  return (
    <section className="relative overflow-hidden rounded-3xl bg-navy-900 p-6 text-white shadow-card sm:p-8">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_80%_at_100%_0%,rgba(201,162,77,0.16),transparent),radial-gradient(40%_70%_at_0%_100%,rgba(120,140,180,0.14),transparent)]" aria-hidden />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(rgba(255,255,255,0.07)_1px,transparent_1px)] bg-[size:22px_22px] [mask-image:linear-gradient(to_left,black,transparent)]" aria-hidden />
      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/[0.06] py-1 pl-1 pr-3.5">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-accent-400 text-navy-900">
              <t.icon className="h-4 w-4" aria-hidden />
            </span>
            <span className="text-[13px] font-semibold text-white">{tr(t.key)}</span>
            <span className="h-1 w-1 rounded-full bg-white/30" aria-hidden />
            <span className="text-[13px] text-navy-300">{today}</span>
          </motion.div>

          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className="mt-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.2em] text-accent-300">
            <span className="h-px w-8 bg-accent-400" aria-hidden />
            {welcome ?? tr("greet.welcomeBack")}
          </motion.p>

          <h1 className="mt-2 flex flex-wrap items-center gap-x-3 text-[36px] font-extrabold leading-[1.05] tracking-tight sm:text-[46px]">
            <span className="sr-only">{`${tr("greet.hello")} ${first}`}</span>
            <span aria-hidden>{tr("greet.hello")}</span>
            <motion.span aria-hidden initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15, type: "spring", stiffness: 240, damping: 20 }} className="bg-gradient-to-br from-[#EED7A1] to-accent-400 bg-clip-text text-transparent">
              {first}
            </motion.span>
            <motion.span aria-hidden initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1, rotate: [0, 18, -10, 18, -4, 0] }} transition={{ delay: 0.4, duration: 1.6 }} className="inline-block origin-[70%_80%] text-[0.75em]">
              👋
            </motion.span>
          </h1>

          {subtitle && <p className="mt-3 max-w-xl text-[15px] text-navy-200 sm:text-base">{subtitle}</p>}
          {chips && <div className="mt-5 flex flex-wrap gap-2">{chips}</div>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    </section>
  );
}

/** Small pill for the banner (dark background). */
export function GreetingChip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.07] px-3 py-1 text-xs font-semibold text-white">
      {icon}
      {children}
    </span>
  );
}
