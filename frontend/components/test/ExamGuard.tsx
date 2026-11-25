"use client";

import { track } from "@/utils/tracker";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Expand, MonitorSmartphone } from "lucide-react";
import { Button } from "@/components/common/Button";
import { Modal } from "@/components/common/Modal";
import { attemptExtras } from "@/services/extras.service";

const inFullscreen = () => typeof document !== "undefined" && !!document.fullscreenElement;

/**
 * Exam integrity during a running test:
 *  - leaving the window (tab/app switch, minimise, exiting full screen) is counted on the server
 *    and the student sees a warning when they come back;
 *  - an "Enter full screen" button (browsers allow full screen only after a click);
 *  - if the test is running on another device, answering here is blocked until the student moves it here.
 */
export function ExamGuard({ attemptId, initialLosses = 0, otherDevice = false, active }: { attemptId: string; initialLosses?: number; otherDevice?: boolean; active: boolean }) {
  const [losses, setLosses] = useState(initialLosses);
  const [warn, setWarn] = useState(false);
  const [full, setFull] = useState(false);
  const [moving, setMoving] = useState(false);
  const last = useRef(0);

  useEffect(() => {
    if (!active) return;
    const lost = () => {
      // One hidden + blur pair (or a quick double event) counts once.
      if (Date.now() - last.current < 1500) return;
      last.current = Date.now();
      setLosses((n) => n + 1);
      track({ category: "test", action: "left_window", status: "warning", data: { attemptId } });
      attemptExtras
        .focusLost(attemptId)
        .then((r) => setLosses(r.focusLosses))
        .catch(() => undefined);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") lost();
      else setWarn(true);
    };
    const onFullscreen = () => {
      const now = inFullscreen();
      setFull(now);
      if (!now && full) {
        lost();
        setWarn(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [attemptId, active, full]);

  // Leave full screen when the test ends.
  useEffect(() => {
    if (!active && inFullscreen()) void document.exitFullscreen().catch(() => undefined);
  }, [active]);

  const enterFullscreen = () => {
    void document.documentElement.requestFullscreen?.().catch(() => undefined);
  };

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
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-navy-900 text-accent-300">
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

  return (
    <>
      {active && !full && typeof document !== "undefined" && document.fullscreenEnabled && (
        <button
          type="button"
          onClick={enterFullscreen}
          className="inline-flex items-center gap-1.5 rounded-lg border border-navy-200 px-2.5 py-1.5 text-xs font-semibold text-navy-700 hover:border-navy-400 hover:text-navy-900"
          title="Full screen keeps distractions away"
        >
          <Expand className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Full screen</span>
        </button>
      )}
      {active && losses > 0 && (
        <span className="hidden items-center gap-1 rounded-lg bg-warning-50 px-2 py-1 text-xs font-semibold text-warning-700 sm:inline-flex" title="Times you left the test window">
          <AlertTriangle className="h-3.5 w-3.5" /> {losses}
        </span>
      )}
      <Modal
        open={warn && active && losses > 0}
        onClose={() => setWarn(false)}
        title="You left the test window"
        description="Switching tabs or apps during a test is recorded and shown with your result to the admin."
        size="sm"
        footer={
          <>
            {!full && typeof document !== "undefined" && document.fullscreenEnabled && (
              <Button
                variant="outline"
                onClick={() => {
                  enterFullscreen();
                  setWarn(false);
                }}
              >
                Go full screen
              </Button>
            )}
            <Button onClick={() => setWarn(false)} data-autofocus>
              Back to the test
            </Button>
          </>
        }
      >
        <p className="flex items-center gap-2 rounded-xl bg-warning-50 px-3.5 py-3 text-sm text-warning-700">
          <AlertTriangle className="h-4 w-4 shrink-0" /> Left the test {losses} {losses === 1 ? "time" : "times"} so far. Please stay on this screen until you submit.
        </p>
      </Modal>
    </>
  );
}
