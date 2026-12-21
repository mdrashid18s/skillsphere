"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { CloudSun, GraduationCap, Moon, Sun, Sunset } from "lucide-react";
import { greetingName } from "@/utils/format";
import { usePrefs } from "@/contexts/PreferencesContext";
import { StudentIdBadge } from "@/components/common/Badge";
import { cn } from "@/utils/cn";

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
  studentId?: string | null;
  courseName?: string | null;
  /** Overrides the heading's lead-in ("Welcome back"). */
  welcome?: string;
  subtitle?: ReactNode;
  /** Buttons under the text (e.g. "Start a new test"). */
  action?: ReactNode;
  /** Small figures under the subtitle (use GreetingStat). */
  chips?: ReactNode;
  /** Panel on the right of the greeting (e.g. the overall percentage gauge), below it on small screens. */
  aside?: ReactNode;
  /** The student's badge, on the right of the action buttons (e.g. "Bronze 4"). */
  badge?: ReactNode;
}

const rise = (delay: number) => ({ initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.4, ease: [0.22, 1, 0.36, 1] as const } });

/**
 * Dashboard hero: a calm white panel. Time of day and date, the student's name, a short line,
 * key figures and the main actions on the left; the overall percentage gauge on the right, set apart by a hairline.
 * One faint indigo wash in the corner is the only decoration.
 */
export function Greeting({ name, studentId, courseName, welcome, subtitle, action, chips, aside, badge }: Props) {
  const { t: tr } = usePrefs();
  const t = timeOfDay();
  const first = greetingName(name) || "there";

  return (
    <section className="no-hover relative overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_90%_at_100%_0%,rgba(62,85,200,0.07),transparent_70%)]" aria-hidden />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-royal-300/50 to-transparent" aria-hidden />

      {/* Greeting + one-line message, then the gauge, then the figures, buttons and badge.
          Desktop: text and actions on the left, the gauge on the right across both rows. */}
      <div className={cn("relative grid gap-3.5 px-4 py-3.5 sm:gap-4 sm:px-5 sm:py-4", aside && "lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center lg:gap-y-3")}>
        <div className={cn("min-w-0", aside && "lg:self-end")}>
          {/* Time of day + Active course badge */}
          <div className="flex flex-wrap items-center gap-2.5">
            <motion.p {...rise(0)} className="flex items-center gap-2 text-[12.5px] font-medium text-navy-700">
              <t.icon className="h-3.5 w-3.5 text-royal-600" aria-hidden />
              {tr(t.key)}
            </motion.p>
            {courseName && (
              <motion.span
                {...rise(0.02)}
                className="inline-flex items-center gap-1.5 rounded-full border border-royal-200 bg-royal-50/90 px-2.5 py-0.5 text-[12px] font-bold text-royal-800 shadow-sm"
              >
                <GraduationCap className="h-3.5 w-3.5 text-royal-600" />
                {courseName}
              </motion.span>
            )}
            {/* Phones: the ID sits up here, so the greeting stays on one line. */}
            <span className="sm:hidden">
              <StudentIdBadge id={studentId} />
            </span>
          </div>

          <motion.h1 {...rise(0.05)} className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[18px] font-bold leading-tight tracking-[-0.025em] text-navy-900 min-[360px]:text-xl sm:text-[23px]">
            <span>
              {welcome ?? tr("greet.welcomeBack")}, <span className="text-accent-400">{first}</span>
            </span>
            <motion.span
              aria-hidden
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1, rotate: [0, 18, -10, 18, -4, 0] }}
              transition={{ delay: 0.25, duration: 1.4 }}
              className="inline-block origin-[70%_80%] text-[0.85em]"
            >
              👋
            </motion.span>
            <StudentIdBadge id={studentId} className="max-sm:hidden" />
          </motion.h1>

          {subtitle && (
            <motion.p {...rise(0.1)} className="mt-1 text-[14px] text-navy-600 sm:truncate">
              {subtitle}
            </motion.p>
          )}
        </div>

        {/* Phones and tablets: the badge sits right under the greeting, above the gauge; the buttons come last. */}
        {badge && aside && (
          <motion.div {...rise(0.12)} className="min-w-0 lg:hidden [&>a]:flex">
            {badge}
          </motion.div>
        )}

        {aside && (
          <motion.div {...rise(0.15)} className="flex justify-center border-t border-navy-100 pt-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            {aside}
          </motion.div>
        )}

        {(chips || action) && (
          <motion.div {...rise(0.15)} className={cn("flex min-w-0 flex-wrap items-center justify-between gap-x-6 gap-y-3", aside && "lg:col-start-1 lg:row-start-2 lg:self-start")}>
            {chips && <div className="flex flex-wrap items-center gap-x-5 gap-y-3">{chips}</div>}
            {action && (
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                {/* Phones: the buttons share one row (two equal columns; a long label wraps inside its button). */}
                <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap [&>*:only-child]:col-span-2 max-sm:[&>*]:h-auto max-sm:[&>*]:min-h-10 max-sm:[&>*]:gap-1.5 max-sm:[&>*]:whitespace-normal max-sm:[&>*]:px-2 max-sm:[&>*]:py-1.5 max-sm:[&>*]:text-center max-sm:[&>*]:text-[13.5px] max-sm:[&>*]:leading-tight max-[359px]:[&>*]:text-[12.5px] max-[359px]:[&_svg]:hidden">
                  {action}
                </div>
                {/* The student's badge, a little apart on the right of the buttons (own row on phones). */}
                {badge && <span className={cn("w-full sm:ml-6 sm:w-auto max-sm:[&>a]:flex", aside && "hidden lg:inline")}>{badge}</span>}
              </div>
            )}
          </motion.div>
        )}
      </div>
    </section>
  );
}

const TONES = {
  royal: "bg-royal-50 text-royal-700 ring-royal-100",
  warning: "bg-warning-50 text-warning-700 ring-warning-500/20",
  orange: "bg-orange-50 text-orange-600 ring-orange-200/70",
  gold: "bg-gold-50 text-gold-600 ring-gold-200/70",
  success: "bg-success-50 text-success-600 ring-success-200/70",
} as const;

/** A key figure in the hero: tinted icon, value and a short label. Figures are separated by hairlines. */
export function GreetingStat({ icon, value, label, tone = "royal" }: { icon: ReactNode; value: ReactNode; label: string; tone?: keyof typeof TONES }) {
  return (
    <div className="flex items-center gap-2.5 sm:[&:not(:first-child)]:border-l sm:[&:not(:first-child)]:border-navy-100 sm:[&:not(:first-child)]:pl-5">
      <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ring-inset [&_svg]:h-4 [&_svg]:w-4", TONES[tone])}>{icon}</span>
      <span className="leading-tight">
        <span className="block font-display text-[17px] font-bold tracking-[-0.02em] text-navy-900 tabular-nums">{value}</span>
        <span className="block text-[12px] text-navy-500">{label}</span>
      </span>
    </div>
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
