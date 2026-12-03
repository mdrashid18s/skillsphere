import { scoreBand, scoreColor } from "@/utils/scoreColor";

/** Red → green bar with a marker at the score, plus its band ("Good", "Excellent"…). */
export function ScoreScale({ value, max = 1000, onDark = false, showBand = true, className }: { value: number; max?: number; onDark?: boolean; showBand?: boolean; className?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className={className}>
      <div className="relative h-1.5 rounded-full" style={{ background: "linear-gradient(90deg, hsl(0 72% 50%), hsl(30 85% 50%), hsl(55 85% 45%), hsl(95 60% 42%), hsl(135 60% 38%))" }}>
        <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow" style={{ left: `${pct}%`, background: scoreColor(value, max) }} aria-hidden />
      </div>
      {showBand && (
        <p className={`mt-1.5 text-xs font-semibold ${onDark ? "text-white" : ""}`} style={onDark ? undefined : { color: scoreColor(value, max) }}>
          {scoreBand(value, max)}
        </p>
      )}
    </div>
  );
}
