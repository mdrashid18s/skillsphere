export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  if (m === 0) return `${sec}s`;
  return sec === 0 ? `${m}m` : `${m}m ${sec}s`;
}

/** Time taken, spelt out: 52 → "52 sec", 144 → "2 min 24 sec", 3720 → "1 hr 2 min". */
export function formatSpan(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s} sec`;
  if (s < 3600) return s % 60 ? `${Math.floor(s / 60)} min ${s % 60} sec` : `${s / 60} min`;
  const m = Math.floor((s % 3600) / 60);
  return `${Math.floor(s / 3600)} hr${m ? ` ${m} min` : ""}`;
}

/** A test's time limit: "45 min", "2 hr", "1 hr 30 min". */
export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if (h === 0) return `${rest} min`;
  return rest === 0 ? `${h} hr` : `${h} hr ${rest} min`;
}

/**
 * Formats a number with at most 1 decimal place, stripping any trailing '.0':
 * e.g. 10 -> "10", 10.0 -> "10", 10.5 -> "10.5", -10 -> "-10", -2.6 -> "-2.6"
 */
export function formatOneDecimal(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  if (Number.isInteger(rounded)) {
    return String(Math.trunc(rounded));
  }
  return rounded.toFixed(1);
}

/**
 * Short form of a big count: 950 -> "950", 1,04,101 -> "104.1K", 2,500,000 -> "2.5M", 3,000,000,000 -> "3B".
 * Pair it with the full number (e.g. in a tooltip) where the exact figure matters.
 */
export function formatCompact(value: number): string {
  const v = Math.round(value);
  const abs = Math.abs(v);
  for (const [size, unit] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]] as const) {
    // 999,950 would round to "1000K": show it as "1M" instead.
    if (abs >= size * 0.99995) return `${formatOneDecimal(v / size)}${unit}`;
  }
  return String(v);
}

export function formatPercent(value: number): string {
  return `${formatOneDecimal(value)}%`;
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  return new Date(iso).toLocaleDateString("en-IN", opts);
}

export function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} h ago`;
  const days = Math.round(hrs / 24);
  if (days < 7) return `${days} d ago`;
  return formatDate(iso);
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** Name for greetings: the first name, or the full name when the first name is 2 letters or shorter (e.g. "MD Rashid"). */
export function greetingName(name: string): string {
  const full = name.trim().replace(/\s+/g, " ");
  const first = firstName(full);
  return first.length <= 2 ? full : first;
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/**
 * The student number shown beside a name ("SS-0005"). Pass the `code` / `userCode` / `studentCode` the API
 * sends — ids themselves arrive encrypted (an id token gives "", never a made-up number).
 */
export function formatStudentId(code: string | number | null | undefined): string {
  if (code === null || code === undefined || code === "") return "";
  const raw = String(code).trim();
  if (/^ss-\d+$/i.test(raw)) return raw.toUpperCase();
  if (/^\d+$/.test(raw)) return `SS-${raw.padStart(4, "0")}`;
  return "";
}
