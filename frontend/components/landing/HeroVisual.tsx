import { CheckCircle2, Clock, Sparkles, TrendingUp, Wifi } from "lucide-react";
import { ScoreRing } from "@/components/charts/ScoreRing";
import { cn } from "@/utils/cn";

const OPTIONS = ["40 m", "80 m", "160 m", "20 m"];
const PICKED = 0;

/** Static product mockup: exam card + progress indicators (no animation). Purely illustrative. */
export function HeroVisual() {
  return (
    <div className="relative mx-auto w-full max-w-[560px]" aria-hidden>
      {/* main exam card */}
      <div className="rounded-3xl border border-white/10 bg-white p-5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)] sm:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-primary-600" />
            <span className="text-xs font-semibold text-navy-700">JEE Main · Physics · Projectile Motion</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1 rounded-full bg-success-50 px-2 py-0.5 text-[11px] font-medium text-success-700 sm:inline-flex">
              <Wifi className="h-3 w-3" /> Saved
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-navy-900 px-2.5 py-1 font-mono text-[11px] font-semibold text-white tabular-nums">
              <Clock className="h-3 w-3" /> 42:18
            </span>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-2 text-xs text-navy-400">
          <span className="font-semibold text-navy-700">Question 18</span> of 50
          <span className="ml-auto rounded-md bg-warning-50 px-1.5 py-0.5 font-medium text-warning-700">Medium</span>
        </div>
        <p className="mt-2 text-[15px] font-medium leading-relaxed text-navy-900">A ball is projected at 45° with a speed of 20 m/s. What is its horizontal range? (g = 10 m/s²)</p>

        <div className="mt-4 grid gap-2">
          {OPTIONS.map((o, i) => (
            <div key={o} className={cn("flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm", i === PICKED ? "border-primary-400 bg-primary-50 text-primary-900" : "border-navy-100 text-navy-700")}>
              <span className={cn("grid h-6 w-6 place-items-center rounded-md text-xs font-bold", i === PICKED ? "bg-primary-700 text-white" : "bg-navy-50 text-navy-500")}>{"ABCD"[i]}</span>
              {o}
            </div>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-10 gap-1.5">
          {Array.from({ length: 20 }).map((_, i) => (
            <span key={i} className={cn("h-2 rounded-full", i < 17 ? (i === 6 || i === 12 ? "bg-violet-400" : "bg-primary-500") : i === 17 ? "bg-accent-400" : "bg-navy-100")} />
          ))}
        </div>
      </div>

      {/* overall percentage */}
      <div className="absolute -right-3 -top-8 sm:-right-10">
        <div className="rounded-2xl border border-navy-100 bg-white p-3 shadow-soft">
          <ScoreRing value={74} max={100} size={92} stroke={8} scoreColored label="Overall %" animated={false} />
        </div>
      </div>

      {/* improvement chip */}
      <div className="absolute -bottom-6 -left-3 sm:-left-12">
        <div className="rounded-2xl border border-navy-100 bg-white px-4 py-3 shadow-soft">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-success-50 text-success-600">
              <TrendingUp className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="text-[11px] font-medium text-navy-500">Kinematics mastery</p>
              <p className="font-display text-sm font-bold text-navy-900">
                68% <span className="text-success-600">→ 81%</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* adaptive chip */}
      <div className="absolute -right-2 bottom-16 hidden sm:block lg:-right-14">
        <div className="rounded-2xl border border-navy-100 bg-white px-3.5 py-2.5 shadow-soft">
          <div className="flex items-center gap-2 text-xs font-semibold text-navy-800">
            <Sparkles className="h-4 w-4 text-violet-600" /> Next set: +10% harder
          </div>
          <div className="mt-2 flex gap-1">
            <span className="h-1.5 w-8 rounded-full bg-success-500" />
            <span className="h-1.5 w-12 rounded-full bg-warning-500" />
            <span className="h-1.5 w-6 rounded-full bg-danger-500" />
          </div>
        </div>
      </div>

      <div className="absolute -left-6 top-10 hidden lg:block">
        <div className="flex items-center gap-2 rounded-full border border-navy-100 bg-white px-3 py-1.5 text-xs font-medium text-navy-700 shadow-soft">
          <CheckCircle2 className="h-3.5 w-3.5 text-success-600" /> Answer saved
        </div>
      </div>
    </div>
  );
}
