/**
 * Categorical chart palette – fixed order, validated for CVD separation & contrast on white
 * (dataviz validate_palette: all checks PASS). Assign by entity, never by rank.
 */
// Navy-blue first to match the #18202F theme (the theme colour itself is too dark/grey for chart marks).
// Order matters: navy-blue and cyan are kept apart so neighbours stay distinguishable.
export const SERIES = ["#355c9e", "#d97706", "#0891b2", "#a672ff"] as const;

/** Status colours are reserved for state (good / warning / critical) and always paired with a label. */
export const STATUS = { good: "#059669", warning: "#d97706", critical: "#dc2626" } as const;

export const GRID = "#e8ebf1";
export const AXIS_TEXT = "#7d889d";

export function masteryTone(pct: number): keyof typeof STATUS {
  if (pct >= 70) return "good";
  if (pct >= 50) return "warning";
  return "critical";
}

/** Decide whether to draw an x-axis tick label without overlapping the pinned final label. */
export function showAxisLabel(index: number, total: number, every: number, gapToLastPx: number, minGapPx = 52): boolean {
  if (index === total - 1) return true;
  return index % every === 0 && gapToLastPx >= minGapPx;
}
