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
  /** Action button (e.g. "Start a new test"). */
  action?: ReactNode;
  /** Chips shown under the subtitle (use GreetingChip). */
  chips?: ReactNode;
  /** Panel on the right of the greeting (e.g. the skill score), below it on small screens. */
  aside?: ReactNode;
}

/** Dashboard welcome banner: compact, light card with a warm gold accent. */
export function Greeting({ name, welcome, subtitle, action, chips, aside }: Props) {
  const { t: tr, locale } = usePrefs();
  const t = timeOfDay();
  const first = greetingName(name) || "there";
  const today = new Date().toLocaleDateString(locale === "hi" ? "hi-IN" : "en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    // Light banner: white to warm cream, a soft gold glow and a faint dot grid on the right.
    <section className="relative overflow-hidden rounded-3xl border border-accent-200/70 bg-gradient-to-br from-white via-white to-accent-50 p-5 text-navy-900 shadow-card no-hover sm:p-6">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(45%_70%_at_100%_0%,rgba(201,162,77,0.16),transparent),radial-gradient(40%_60%_at_0%_100%,rgba(24,32,47,0.04),transparent)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(rgba(24,32,47,0.07)_1px,transparent_1px)] bg-[size:20px_20px] [mask-image:linear-gradient(to_left,black,transparent)]"
        aria-hidden
      />

      {/* Top row: Time pill + Action button */}
      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <motion.div
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 rounded-full border border-navy-100 bg-white/80 py-1 pl-1 pr-3 shadow-sm"
        >
          <span className="grid h-6 w-6 place-items-center rounded-full bg-accent-400 text-navy-900 shadow-sm">
            <t.icon className="h-3.5 w-3.5" aria-hidden />
          </span>
          <span className="text-xs font-semibold text-navy-900">{tr(t.key)}</span>
          <span className="h-1 w-1 rounded-full bg-navy-200" aria-hidden />
          <span className="text-xs text-navy-500">{today}</span>
        </motion.div>

        {action && (
          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="shrink-0">
            {action}
          </motion.div>
        )}
      </div>

      <div className="relative mt-3.5 flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
      {/* Greeting info */}
      <div className="min-w-0">
        <motion.p
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-accent-600"
        >
          <span className="h-px w-6 bg-accent-400" aria-hidden />
          {welcome ?? tr("greet.welcomeBack")}
        </motion.p>

        <h1 className="mt-1 flex flex-wrap items-center gap-x-2.5 text-2xl font-extrabold leading-tight tracking-tight text-navy-900 sm:text-3xl">
          <span className="sr-only">{`${tr("greet.hello")} ${first}`}</span>
          <span aria-hidden>{tr("greet.hello")}</span>
          <motion.span
            aria-hidden
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, type: "spring", stiffness: 240, damping: 20 }}
            className="bg-gradient-to-br from-accent-500 to-accent-700 bg-clip-text text-transparent"
          >
            {first}
          </motion.span>
          <motion.span
            aria-hidden
            initial={{ opacity: 0, scale: 0.4 }}
            animate={{ opacity: 1, scale: 1, rotate: [0, 18, -10, 18, -4, 0] }}
            transition={{ delay: 0.25, duration: 1.4 }}
            className="inline-block origin-[70%_80%] text-[0.8em]"
          >
            👋
          </motion.span>
        </h1>

        {subtitle && <p className="mt-1.5 max-w-xl text-xs leading-relaxed text-navy-500 sm:text-sm">{subtitle}</p>}
        {chips && <div className="mt-3 flex flex-wrap gap-2">{chips}</div>}
      </div>
      {aside && (
        <motion.div initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 }} className="shrink-0">
          {aside}
        </motion.div>
      )}
      </div>
    </section>
  );
}

/** Small pill for the banner (light background). */
export function GreetingChip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-navy-100 bg-white px-3 py-1 text-xs font-semibold text-navy-700 shadow-sm">
      {icon}
      {children}
    </span>
  );
}
