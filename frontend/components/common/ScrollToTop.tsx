"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { cn } from "@/utils/cn";

const SIZE = 52;
const STROKE = 3;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
/** Show the button once the visitor has scrolled this far (px). */
const SHOW_AFTER = 320;

/**
 * Floating "back to top" button in the site's dark navy theme:
 * a white base with a grey track, a navy ring that fills as the page scrolls,
 * and a navy disc with a white arrow in the centre.
 */
export function ScrollToTop() {
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      setProgress(max > 0 ? Math.min(1, Math.max(0, y / max)) : 0);
      setVisible(y > SHOW_AFTER);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const scrollUp = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <button
      type="button"
      onClick={scrollUp}
      aria-label="Back to top"
      title="Back to top"
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      style={{ width: SIZE, height: SIZE }}
      className={cn(
        "group fixed bottom-6 right-5 z-40 rounded-full bg-white p-0 leading-none sm:bottom-8 sm:right-8",
        "shadow-[0_4px_16px_-4px_rgba(24,32,47,0.28),0_0_0_1px_rgba(24,32,47,0.06)]",
        "transition-[opacity,transform] duration-300 ease-out",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-900 focus-visible:ring-offset-2",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
      )}
    >
      {/* Scroll-progress ring, drawn exactly on the button's box */}
      <svg
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="pointer-events-none absolute left-0 top-0 block -rotate-90"
        aria-hidden="true"
      >
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="#E3E7EE" strokeWidth={STROKE} />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="#18202F"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
          className="transition-[stroke-dashoffset] duration-150 ease-out"
        />
      </svg>

      {/* Navy disc with the arrow, centred inside the ring */}
      <span
        className={cn(
          "absolute left-1/2 top-1/2 grid h-[38px] w-[38px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full",
          "bg-navy-900 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]",
          "transition-colors duration-200 group-hover:bg-navy-800",
        )}
      >
        <ArrowUp className="h-[18px] w-[18px] transition-transform duration-200 group-hover:-translate-y-0.5" strokeWidth={2.4} />
      </span>
    </button>
  );
}
