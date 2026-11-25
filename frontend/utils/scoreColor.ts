/**
 * Colour for a score from red (low) through orange / yellow to green (high), e.g. skill score 0–1000.
 * Hue runs 0° (red) → 135° (green); slightly darker in the middle so yellow stays readable on white.
 */
export function scoreColor(value: number, max = 1000): string {
  const t = Math.max(0, Math.min(1, max ? value / max : 0));
  const hue = Math.round(135 * t);
  const light = 44 - Math.round(8 * Math.sin(Math.PI * t)); // 44% at the ends, 36% for yellow
  return `hsl(${hue} 72% ${light}%)`;
}

/** Light background of the same colour (chips, badges). */
export function scoreTint(value: number, max = 1000): string {
  const t = Math.max(0, Math.min(1, max ? value / max : 0));
  return `hsl(${Math.round(135 * t)} 75% 94%)`;
}

/** Word for a skill score band. */
export function scoreBand(value: number, max = 1000): string {
  const t = max ? value / max : 0;
  return t < 0.3 ? "Needs work" : t < 0.5 ? "Developing" : t < 0.7 ? "Good" : t < 0.85 ? "Very good" : "Excellent";
}
