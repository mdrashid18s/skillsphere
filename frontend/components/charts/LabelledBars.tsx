"use client";

import { useState } from "react";

export interface LabelledBar {
  /** Short label for the axis and the screen-reader table, e.g. "8 Dec". */
  label: string;
  /** The full date for the hover tip, e.g. "8 Dec 2026" (the label when not given). */
  tip?: string;
  value: number;
}

/** Room above the tallest bar for the hover tip. */
const TIP_ROOM = 40;

/**
 * Simple bars without numbers on them: hovering (or tapping) a bar shows its date and count in a small
 * tip above it. Empty days are a faint stub on the baseline. Under the bars: the first, middle and last labels.
 */
export function LabelledBars({
  data,
  color,
  height = 170,
  ariaLabel,
  axis,
  valueText = (v) => String(v),
}: {
  data: LabelledBar[];
  color: string;
  height?: number;
  ariaLabel: string;
  /** Labels for the first, middle (floor((n - 1) / 2)) and last bars. */
  axis: [string, string, string];
  /** The count as the tip reads it, e.g. "3 published". */
  valueText?: (value: number) => string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const room = height - TIP_ROOM;
  const barHeight = (v: number) => (v > 0 ? Math.max(4, (v / max) * room) : 3);
  const shown = active !== null ? data[active] : undefined;

  // The tip sits centred over its bar, kept inside the chart at both ends.
  const n = Math.max(1, data.length);
  const tipPlace = (i: number) => {
    const centre = ((i + 0.5) / n) * 100;
    if (centre < 15) return { left: `${(i / n) * 100}%` };
    if (centre > 85) return { right: `${(1 - (i + 1) / n) * 100}%` };
    return { left: `${centre}%`, transform: "translateX(-50%)" };
  };

  return (
    <div>
      <div aria-hidden className="relative flex items-end gap-[3px] sm:gap-1" style={{ height }} onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}>
        {data.map((d, i) => (
          <div
            key={`${d.label}-${i}`}
            className="flex h-full min-w-0 flex-1 cursor-default flex-col items-center justify-end"
            // A mouse shows the tip on hover; a tap shows it, a second tap hides it (a tap also sends
            // mouse-enter first, which would open and at once close the tip).
            onPointerEnter={(e) => e.pointerType === "mouse" && setActive(i)}
            onClick={() => setActive((cur) => (cur === i ? null : i))}
          >
            <div
              className="w-full rounded-t-[4px] transition-[height,filter] duration-300"
              style={{
                height: barHeight(d.value),
                backgroundColor: d.value > 0 ? color : active === i ? "#cbd2dd" : "#e8ebf1",
                filter: active === i && d.value > 0 ? "brightness(0.88)" : undefined,
              }}
            />
          </div>
        ))}
        {shown && active !== null && (
          <div className="pointer-events-none absolute z-10 whitespace-nowrap rounded-lg bg-navy-900 px-2.5 py-1.5 text-white shadow-lg" style={{ bottom: barHeight(shown.value) + 6, ...tipPlace(active) }}>
            <p className="text-[11px] leading-tight text-white/70">{shown.tip ?? shown.label}</p>
            <p className="text-[12.5px] font-semibold leading-tight tabular-nums">{valueText(shown.value)}</p>
          </div>
        )}
      </div>
      {/* First, middle and last labels, each under its own bar (the middle one is bar floor((n - 1) / 2)). */}
      <div aria-hidden className="relative mt-2 h-4 text-[11px] text-navy-400">
        <span className="absolute left-0 whitespace-nowrap">{axis[0]}</span>
        {axis[1] && (
          <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${((Math.floor((n - 1) / 2) + 0.5) / n) * 100}%` }}>
            {axis[1]}
          </span>
        )}
        <span className="absolute right-0 whitespace-nowrap">{axis[2]}</span>
      </div>
      {/* A table ignores the 1px sr-only width, so the hidden box is a div around it (else the page scrolls sideways). */}
      <div className="sr-only">
        <table>
          <caption>{ariaLabel}</caption>
          <tbody>
            {data.map((d, i) => (
              <tr key={`${d.label}-${i}`}>
                <th>{d.tip ?? d.label}</th>
                <td>{valueText(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
