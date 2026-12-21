"use client";

import { track } from "@/utils/tracker";
import { flushTestLog, logTest } from "@/utils/testLog";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Maximize, MonitorSmartphone, X } from "lucide-react";
import { Button } from "@/components/common/Button";
import { attemptExtras } from "@/services/extras.service";
import { testService } from "@/services/test.service";
import { canFullscreen, enterFullscreen, exitFullscreen, inFullscreen } from "@/utils/fullscreen";
import { cn } from "@/utils/cn";
import { normalizePath } from "@/utils/paths";

/** Warnings when the super admin hasn't set any (the backend always sends the course's value). */
export const DEFAULT_MAX_WARNINGS = 3;

type Flash = { n: number; how: "tab" | "fullscreen" };

/**
 * Exam integrity during a running test:
 *  - the test runs in full screen: it is entered on "Start Test"; after exiting it, the test is covered
 *    until the student enters full screen again (browsers allow it only from a click; where full screen
 *    isn't supported, e.g. iPhone Safari, the test runs without it);
 *  - there is no resuming: leaving the test screen (another tab or app, minimising, closing or reloading
 *    the page) submits the test at once (onLeave);
 *  - exiting full screen (making the screen smaller) gives a warning, counted on the server, with a flash
 *    message showing the warnings left; after `maxWarnings` warnings (0 = none), doing it again submits;
 *  - the super admin sets the warnings and can turn the screen lock off per course (then none of this runs);
 *  - if the test is running on another device, answering here is blocked until the student moves it here.
 */
export function ExamGuard({
  attemptId,
  otherDevice = false,
  active: running,
  onLeave,
  initialLosses = 0,
  screenLock = true,
  maxWarnings = DEFAULT_MAX_WARNINGS,
}: {
  attemptId: string;
  otherDevice?: boolean;
  active: boolean;
  /** The test must end now: "tab" = left the screen, "fullscreen" = exited full screen with no warnings left. */
  onLeave: (how: "tab" | "fullscreen") => void;
  initialLosses?: number;
  /** Set by the super admin per course: off = no full screen, no tab check, no warnings. */
  screenLock?: boolean;
  /** Warnings before leaving the screen submits the test (0 = at once). */
  maxWarnings?: number;
}) {
  const active = running && screenLock;
  const max = Math.max(0, maxWarnings);
  const [full, setFull] = useState(inFullscreen);
  const [supported, setSupported] = useState(false);
  const [moving, setMoving] = useState(false);
  const [flash, setFlash] = useState<Flash | null>(null);
  // Warnings used so far (shown in the test header).
  const [used, setUsed] = useState(initialLosses);
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;
  const wasFull = useRef(inFullscreen());
  const losses = useRef(initialLosses);
  const last = useRef(0);
  // The student has left: the test is being submitted.
  const gone = useRef(false);

  useEffect(() => setSupported(canFullscreen()), []);

  // Test log: every time the student leaves or returns (with the time away), app switches, copy / paste
  // and right-click. Recorded whether or not the course's screen lock is on.
  useEffect(() => {
    if (!running) return;
    let hiddenAt = 0;
    let fsExitAt = 0;
    let blurAt = 0;
    let blurTimer: ReturnType<typeof setTimeout> | undefined;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        logTest(attemptId, "tab_hidden");
      } else if (hiddenAt) {
        logTest(attemptId, "tab_visible", { durationMs: Date.now() - hiddenAt });
        hiddenAt = 0;
      }
    };
    const onFullscreen = () => {
      if (inFullscreen()) {
        logTest(attemptId, "fullscreen_enter", fsExitAt ? { durationMs: Date.now() - fsExitAt } : {});
        fsExitAt = 0;
      } else {
        fsExitAt = Date.now();
        logTest(attemptId, "fullscreen_exit");
      }
    };
    // Another window or app on top while this tab stays visible (a tab switch is logged as tab_hidden instead).
    const onBlur = () => {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        if (document.visibilityState === "visible" && !document.hasFocus()) {
          blurAt = Date.now();
          logTest(attemptId, "window_blur");
        }
      }, 300);
    };
    const onFocus = () => {
      clearTimeout(blurTimer);
      if (blurAt) {
        logTest(attemptId, "window_focus", { durationMs: Date.now() - blurAt });
        blurAt = 0;
      }
    };
    const onCopy = () => logTest(attemptId, "copy");
    const onPaste = () => logTest(attemptId, "paste");
    const onMenu = () => logTest(attemptId, "right_click");
    const onClose = () => {
      logTest(attemptId, "page_close");
      flushTestLog();
    };
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("copy", onCopy);
    document.addEventListener("paste", onPaste);
    document.addEventListener("contextmenu", onMenu);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onClose);
    return () => {
      clearTimeout(blurTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("contextmenu", onMenu);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onClose);
    };
  }, [attemptId, running]);

  useEffect(() => {
    if (otherDevice) logTest(attemptId, "other_device");
  }, [attemptId, otherDevice]);

  useEffect(() => {
    if (!active) return;
    let fsTimer: ReturnType<typeof setTimeout> | undefined;
    // Leaving the test screen (another tab or app, closing or reloading the page) submits at once: no
    // warning and no way back into the test.
    const leaveNow = (how: Flash["how"]) => {
      if (gone.current) return;
      gone.current = true;
      clearTimeout(fsTimer);
      track({ category: "test", action: how === "tab" ? "left_window" : "left_fullscreen", status: "warning", data: { attemptId, warning: losses.current + 1 } });
      logTest(attemptId, "left_submit", { data: { warning: losses.current + 1, max, how } });
      flushTestLog();
      setFlash(null);
      onLeaveRef.current(how);
    };
    // Exiting full screen (the screen made smaller) gives a warning; past the warnings it submits too.
    const warn = () => {
      if (gone.current || Date.now() - last.current < 1500) return;
      last.current = Date.now();
      const n = losses.current + 1;
      losses.current = n;
      setUsed(Math.min(n, max));
      if (n > max) {
        // Tell the server first: past the warnings it ends the test itself, even if this tab is closed
        // before the normal submit finishes.
        attemptExtras.focusLost(attemptId).catch(() => undefined);
        leaveNow("fullscreen");
        return;
      }
      track({ category: "test", action: "left_fullscreen", status: "warning", data: { attemptId, warning: n } });
      logTest(attemptId, "warning_shown", { data: { warning: n, max, how: "fullscreen" } });
      setFlash({ n, how: "fullscreen" });
      attemptExtras
        .focusLost(attemptId)
        .then((r) => {
          losses.current = Math.max(losses.current, r.focusLosses);
          setUsed(Math.min(losses.current, max));
        })
        .catch(() => undefined);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leaveNow("tab");
    };
    const onFullscreen = () => {
      const now = inFullscreen();
      setFull(now);
      // Switching tab also drops full screen: wait a moment, and if the page went hidden it was a tab
      // switch (submitted above), not a warning.
      if (!now && wasFull.current) {
        clearTimeout(fsTimer);
        fsTimer = setTimeout(() => {
          if (document.visibilityState === "visible") warn();
        }, 600);
      }
      wasFull.current = now;
    };
    // Closing or reloading the page: submit with a request that outlives the page. Sent even when the
    // "hidden" step above already started a submit (the page may unload before that one goes out);
    // the server keeps the first.
    const onPageHide = () => {
      if (!gone.current) {
        gone.current = true;
        logTest(attemptId, "left_submit", { data: { warning: losses.current + 1, max, how: "close" } });
        flushTestLog();
      }
      testService.submit(attemptId, "left_window").catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      clearTimeout(fsTimer);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [attemptId, active, max]);

  // Leaving the test page inside the site (browser Back, a link) is leaving the screen too: submit.
  // Checked a moment after the guard goes away, so a quick remount (dev double render) or the error
  // screen (same address) does not count.
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    return () => {
      if (!activeRef.current) return;
      const path = `/test/${attemptId}`;
      setTimeout(() => {
        if (!normalizePath(window.location.pathname).endsWith(path)) {
          logTest(attemptId, "left_submit", { data: { how: "navigate" } });
          flushTestLog();
          testService.submit(attemptId, "left_window").catch(() => undefined);
        }
      }, 300);
    };
  }, [attemptId]);

  // Leave full screen when the test ends.
  useEffect(() => {
    if (!active) exitFullscreen();
  }, [active]);

  const continueHere = async () => {
    setMoving(true);
    try {
      await attemptExtras.continueHere(attemptId);
      window.location.reload();
    } catch {
      setMoving(false);
    }
  };

  if (otherDevice) {
    return (
      <div className="fixed inset-0 z-[90] grid place-items-center bg-navy-950/70 p-4 backdrop-blur-sm" role="alertdialog" aria-label="Test open on another device">
        <div className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-2xl">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl icon-chip">
            <MonitorSmartphone className="h-6 w-6" />
          </span>
          <p className="mt-4 font-display text-lg font-semibold text-navy-900">This test is open on another device</p>
          <p className="mt-1.5 text-sm text-navy-500">A test can run on one device at a time. Continue here and the other device will stop accepting answers. Your saved answers and the timer stay the same.</p>
          <Button className="mt-6 w-full" loading={moving} onClick={() => void continueHere()}>
            Continue on this device
          </Button>
        </div>
      </div>
    );
  }

  const left = Math.max(0, max - used);
  const overlay = active && supported && !full;

  return (
    <>
      {/* Warnings left, always visible in the test header. */}
      {active && (
        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold",
            left === max ? "bg-navy-50 text-navy-600" : left === 0 ? "bg-danger-50 text-danger-700" : "bg-warning-50 text-warning-700",
          )}
          title={max === 0 ? "Switching tab or app, or exiting full screen, submits your test." : "Switching tab or app submits your test. Exiting full screen uses a warning; with none left, it submits your test."}
          aria-label={max === 0 ? "No warnings: leaving the screen submits the test" : `${left} of ${max} warnings left`}
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          {max === 0 ? (
            <span>No warnings</span>
          ) : (
            <>
              <span className="hidden sm:inline">Warnings left</span>
              <span className="tabular-nums">
                {left}/{max}
              </span>
            </>
          )}
        </span>
      )}
      {/* Full screen is required: cover the test until it's on. A warning just given is shown in this
          same card (one message, not two). */}
      {overlay && (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-navy-950/80 p-4 backdrop-blur-md" role="alertdialog" aria-labelledby="fs-title" aria-describedby="fs-desc">
          <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white text-center shadow-2xl">
            {flash && <WarningStrip flash={flash} max={max} />}
            <div className="p-7">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl icon-chip">
                <Maximize className="h-6 w-6" />
              </span>
              <p id="fs-title" className="mt-4 font-display text-lg font-bold text-navy-900">
                Enter full screen to continue
              </p>
              <p id="fs-desc" className="mt-1.5 text-sm text-navy-500">
                The test runs in full screen and the timer keeps running.{" "}
                {left > 0
                  ? `Exiting full screen uses a warning (${left} of ${max} left). Switching tab or app submits your test.`
                  : "No warnings left: exiting full screen or switching tab or app submits your test."}
              </p>
              <Button
                variant="accent"
                className="mt-6 w-full font-bold"
                leftIcon={<Maximize className="h-4 w-4" />}
                onClick={() => {
                  setFlash(null);
                  void enterFullscreen();
                }}
                data-autofocus
              >
                Enter full screen
              </Button>
            </div>
          </div>
        </div>
      )}
      <WarningFlash flash={active && !overlay ? flash : null} max={max} onClose={() => setFlash(null)} />
    </>
  );
}

/** The warning at the top of the "Enter full screen" card: which warning it is and the warnings used. */
function WarningStrip({ flash, max }: { flash: Flash; max: number }) {
  const left = max - flash.n;
  const final = left <= 0;
  return (
    <div role="alert" className={cn("border-b px-6 py-4 text-left", final ? "border-danger-300 bg-danger-50" : "border-warning-300 bg-warning-50")}>
      <div className="flex items-center gap-2">
        <AlertTriangle className={cn("h-4 w-4 shrink-0", final ? "text-danger-600" : "text-warning-700")} />
        <p className={cn("text-xs font-bold uppercase tracking-[0.14em]", final ? "text-danger-700" : "text-warning-700")}>
          {final ? "Final warning" : `Warning ${flash.n} of ${max}`} · {flash.how === "fullscreen" ? "You exited full screen" : "You left the test screen"}
        </p>
      </div>
      <div className="mt-2.5 flex gap-1.5">
        {Array.from({ length: max }, (_, i) => (
          <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < flash.n ? (final ? "bg-danger-500" : "bg-warning-500") : "bg-white")} />
        ))}
      </div>
    </div>
  );
}

/**
 * The warning shown each time the student leaves the test screen: which warning it is, how many
 * are left, and what happens next. Hides itself a few seconds after the student is back.
 */
function WarningFlash({ flash, max, onClose }: { flash: Flash | null; max: number; onClose: () => void }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!flash) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Start the timer only while the page is visible, so the student sees it when they come back.
    const arm = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") timer = setTimeout(() => onCloseRef.current(), 8000);
    };
    arm();
    document.addEventListener("visibilitychange", arm);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", arm);
    };
  }, [flash]);

  const left = flash ? max - flash.n : 0;
  const final = left === 0;

  return (
    <AnimatePresence>
      {flash && (
        <motion.div
          key={flash.n}
          role="alert"
          aria-live="assertive"
          initial={{ opacity: 0, y: -16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ type: "spring", stiffness: 420, damping: 32 }}
          // Below the test header, so nothing at the top of the window covers it.
          className="fixed inset-x-0 top-20 z-[100] mx-auto w-[calc(100%-2rem)] max-w-lg"
        >
          <div className={cn("overflow-hidden rounded-2xl border bg-white shadow-2xl", final ? "border-danger-300" : "border-warning-300")}>
            <div className="flex items-start gap-3 p-4">
              <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", final ? "bg-danger-50 text-danger-600" : "bg-warning-50 text-warning-700")}>
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("text-xs font-bold uppercase tracking-[0.14em]", final ? "text-danger-600" : "text-warning-700")}>
                  {final ? "Final warning" : `Warning ${flash.n} of ${max}`}
                </p>
                <p className="mt-0.5 font-display text-[15px] font-bold text-navy-900">
                  {flash.how === "fullscreen" ? "You exited full screen" : "You left the test screen"}
                </p>
                <p className="mt-1 text-sm text-navy-600">
                  {final
                    ? "Exiting full screen once more will submit your test automatically."
                    : `Keep the test in full screen. ${left} ${left === 1 ? "warning" : "warnings"} left; after that, your test is submitted automatically.`}
                </p>
              </div>
              <button type="button" onClick={onClose} className="rounded-lg p-1 text-navy-400 hover:bg-navy-50 hover:text-navy-700" aria-label="Dismiss warning">
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* Warnings used, one bar per warning. */}
            <div className="flex gap-1.5 px-4 pb-4">
              {Array.from({ length: max }, (_, i) => (
                <span key={i} className={cn("h-1.5 flex-1 rounded-full", i < flash.n ? (final ? "bg-danger-500" : "bg-warning-500") : "bg-navy-100")} />
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
