"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock, Flag, ListChecks, Maximize, MinusCircle, PlayCircle, PlusCircle, Save, ShieldAlert, Timer, Trophy } from "lucide-react";
import type { SelectionLabels } from "@/types/catalog";
import type { TestSummaryConfig } from "@/types/test";
import { useRouter } from "next/navigation";
import { Button } from "@/components/common/Button";
import { Spinner } from "@/components/common/Feedback";
import { useSite } from "@/contexts/SiteContext";
import { LogoMark } from "@/components/common/Logo";
import { formatMinutes } from "@/utils/format";
import { cn } from "@/utils/cn";

interface Props {
  labels: SelectionLabels;
  /** A ready-made test (Free / Plan test): its own title, detail rows and note replace the ones built from `labels`. */
  heading?: string;
  description?: string | null;
  details?: { k: string; v?: string | null }[];
  /** Shown in the yellow box; null hides it. */
  note?: ReactNode | null;
  /** Extra numbered rules, e.g. attempts left. */
  extraRules?: ReactNode[];
  config: TestSummaryConfig | null;
  /** Screen lock on for this course: full screen + tab check, with this many warnings. */
  screenLock: boolean;
  maxWarnings: number;
  starting: boolean;
  onBegin: () => void;
  onCancel: () => void;
}

/**
 * Full-screen instructions shown after "Start test" and before the paper is created: the test at a glance,
 * the marking scheme, how the exam screen works and the screen-lock rules, then a declaration and
 * "Begin test". The timer starts only on "Begin test" (that is when the attempt is created).
 */
export function TestBriefing({ labels, heading, description, details, note, extraRules = [], config, screenLock, maxWarnings, starting, onBegin, onCancel }: Props) {
  const [agreed, setAgreed] = useState(false);
  const router = useRouter();
  const { href } = useSite();

  // While the student reads the rules, load the exam screen's code, so it opens at once after Begin test.
  useEffect(() => {
    router.prefetch(href("/test/0"));
  }, [router, href]);

  // Esc / back closes the briefing (nothing has started yet).
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && !starting && onCancel();
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", k);
      document.body.style.overflow = "";
    };
  }, [onCancel, starting]);

  const practice = labels.mode === "Practice test";
  const isPyq = labels.mode?.startsWith("Previous Year");
  // "Physics · Kinematics" (topic), "Physics · Practice test", or "Physics · Previous Year Questions (PYQ) · All years".
  const title = heading ?? [labels.subject, practice ? `${labels.mode}${labels.level ? ` · ${labels.level}` : ""}` : isPyq ? `${labels.mode}${labels.year ? ` · ${labels.year}` : ""}` : (labels.topic ?? labels.mode)].filter(Boolean).join(" · ");
  const course = labels.class ? `${labels.class}${labels.board ? ` · ${labels.board}` : ""}` : labels.exam;
  const q = config?.totalQuestions ?? 0;
  const maxMarks = config ? q * config.marksPerQuestion : 0;

  const facts = [
    { icon: ListChecks, label: "Questions", value: config ? String(q) : "—", tone: "tone-indigo" },
    { icon: Clock, label: "Duration", value: config ? formatMinutes(config.durationMinutes) : "—", tone: "tone-info" },
    { icon: Trophy, label: "Maximum marks", value: config ? String(maxMarks) : "—", tone: "tone-success" },
    { icon: MinusCircle, label: "Negative marking", value: config ? (config.negativeMarks > 0 ? `−${config.negativeMarks} per wrong` : "None") : "—", tone: config && config.negativeMarks > 0 ? "tone-danger" : "tone-slate" },
  ];

  const rules: { icon: typeof Save; text: React.ReactNode }[] = [
    { icon: PlusCircle, text: config ? <>Each correct answer earns <b>+{config.marksPerQuestion}</b>.</> : "Each correct answer earns marks." },
    {
      icon: MinusCircle,
      text: config && config.negativeMarks > 0 ? <>Each wrong answer costs <b>−{config.negativeMarks}</b>. Questions you leave blank score 0, so skip when unsure.</> : "There is no negative marking. Questions you leave blank score 0.",
    },
    { icon: Timer, text: <>The timer starts when you press <b>Begin test</b>. It runs on our server, so it keeps running even if you close the tab.</> },
    { icon: Save, text: "Every answer saves automatically. If the page reloads, you continue where you left off." },
    { icon: Flag, text: "Skip unsure questions by tapping “Mark for Review” (light grey in the palette) so you can finish known ones first and return later." },
    { icon: CheckCircle2, text: "Submit when you are done. When time runs out, the test submits automatically." },
    ...extraRules.map((text) => ({ icon: CheckCircle2, text })),
  ];
  const rows = details ?? [
    { k: "Category", v: labels.category },
    { k: labels.class ? "Class" : "Exam", v: course },
    { k: "Subject", v: labels.subject },
    { k: "Test type", v: labels.mode },
    ...(practice && labels.level ? [{ k: "Level", v: labels.level }] : []),
    ...(!practice && labels.topic ? [{ k: "Topic", v: labels.topic }] : []),
  ];
  const yellowNote =
    note !== undefined
      ? note
      : practice
        ? "Questions come from every topic of the subject, spread across them. If the subject has fewer questions, the test is shorter."
        : "Questions come from the whole topic. If the topic doesn’t have enough, related topics of the subject are included.";

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-labelledby="briefing-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[120] flex flex-col bg-surface"
    >
      {/* Top bar */}
      <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-navy-100 bg-white px-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <LogoMark className="h-9 w-9" />
          <div className="min-w-0 leading-tight">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-navy-500">Test instructions</p>
            <p className="truncate text-[14px] font-semibold text-navy-900">{title || "Your test"}</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" leftIcon={<ArrowLeft />} onClick={onCancel} disabled={starting}>
          Back
        </Button>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-4 sm:px-6 sm:py-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          {/* Test at a glance */}
          <section className="space-y-3">
            <div className="rounded-2xl border border-navy-100 bg-white p-4 shadow-card sm:p-5">
              <h1 id="briefing-title" className="font-display text-[22px] font-bold leading-snug tracking-[-0.015em] text-navy-900">
                {title || "Your test"}
              </h1>
              {description && <p className="mt-1.5 text-[14px] leading-relaxed text-navy-500">{description}</p>}
              <dl className="mt-4 divide-y divide-navy-100 text-[14px]">
                {rows.map((r) => (
                  <div key={r.k} className="flex items-center justify-between gap-4 py-2.5">
                    <dt className="text-navy-500">{r.k}</dt>
                    <dd className="text-right font-semibold text-navy-900">{r.v ?? "—"}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {facts.map((f) => (
                <div key={f.label} className={cn("tint-flat rounded-xl border p-4", f.tone)}>
                  <span className="flex items-center gap-2 text-[12px] font-medium text-navy-600">
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/80" style={{ color: "var(--tone-fg)" }}>
                      <f.icon className="h-4 w-4" />
                    </span>
                    {f.label}
                  </span>
                  <p className="mt-2.5 font-display text-[20px] font-bold leading-none tracking-[-0.02em] text-navy-900 tabular-nums">{f.value}</p>
                </div>
              ))}
            </div>
            {yellowNote && (
              <p className="flex gap-2.5 rounded-xl bg-warning-50 px-4 py-3 text-[13px] leading-relaxed text-warning-800 ring-1 ring-inset ring-warning-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{yellowNote}</span>
              </p>
            )}
          </section>

          {/* Instructions */}
          <section className="flex flex-col rounded-2xl border border-navy-100 bg-white shadow-card">
            <div className="border-b border-navy-100 px-4 py-3 sm:px-5">
              <h2 className="font-display text-[16px] font-semibold text-navy-900">Please read carefully</h2>
              <p className="text-[13px] text-navy-500">These rules apply for the whole test.</p>
            </div>
            <ol className="space-y-2.5 px-4 py-4 sm:px-5">
              {rules.map((r, i) => (
                <li key={i} className="flex gap-3 text-[14px] leading-relaxed text-navy-700">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-royal-50 text-[12px] font-semibold text-royal-700 ring-1 ring-inset ring-royal-100">{i + 1}</span>
                  <span className="flex-1 [&_b]:font-semibold [&_b]:text-navy-900">{r.text}</span>
                </li>
              ))}
            </ol>

            {screenLock && (
              <div className="mx-5 mb-5 rounded-xl bg-danger-50 px-4 py-3.5 ring-1 ring-inset ring-danger-100 sm:mx-6">
                <p className="flex items-center gap-2 text-[13.5px] font-semibold text-danger-700">
                  <ShieldAlert className="h-4 w-4" /> Screen lock is on
                </p>
                <ul className="mt-2 space-y-1.5 text-[13px] leading-relaxed text-navy-700">
                  <li className="flex gap-2">
                    <Maximize className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger-600" /> The test stays in full screen. Don’t press Esc, switch tabs or open another app.
                  </li>
                  <li className="flex gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger-600" />
                    {maxWarnings > 0 ? (
                      <span>
                        Leaving the test screen gives a warning. After <b className="font-semibold text-navy-900">{maxWarnings} {maxWarnings === 1 ? "warning" : "warnings"}</b>, doing it again <b className="font-semibold text-navy-900">submits your test automatically</b>.
                      </span>
                    ) : (
                      <span>
                        Leaving the test screen <b className="font-semibold text-navy-900">submits your test straight away</b>.
                      </span>
                    )}
                  </li>
                </ul>
              </div>
            )}

            {/* Declaration + begin */}
            <div className="mt-auto border-t border-navy-100 bg-surface/70 px-4 py-3.5 sm:px-5">
              <label className="flex cursor-pointer items-start gap-3 text-[13.5px] leading-relaxed text-navy-700">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 rounded border-navy-300" />
                I have read the instructions and I am ready to start. I will not take outside help during the test.
              </label>
              <div className="mt-4 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[12px] text-navy-500">The clock starts the moment you press Begin test.</p>
                <Button size="lg" onClick={onBegin} loading={starting} disabled={!agreed || !config} leftIcon={<PlayCircle />}>
                  Begin test
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* After Begin test: the paper is being made and the exam screen is opening. Covers everything so it
          never looks stuck; the exam screen replaces it. */}
      {starting && (
        <div role="status" aria-live="polite" className="absolute inset-0 z-10 grid place-items-center bg-surface/90 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-4 text-center">
            <Spinner className="h-10 w-10" />
            <div>
              <p className="font-display text-lg font-bold text-navy-900">Starting your test…</p>
              <p className="mt-1 text-sm text-navy-500">Getting your questions ready. This takes just a moment.</p>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}
