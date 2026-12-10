"use client";

import { useMemo, type ReactNode } from "react";
import { Award, Plus, Trash2 } from "lucide-react";
import type { BadgeAdminData, BadgeRules, PointBand } from "@/services/badge.service";
import { Card, CardBody, CardHeader } from "@/components/common/Card";
import { Button } from "@/components/common/Button";
import { cn } from "@/utils/cn";

/*
 * The parts of the admin Points & Badges page (/super-admin/badges): who earns points, points per
 * test and the badge levels. The page loads and saves; these only edit the rules in memory.
 */

const numInput =
  "h-9 w-full rounded-lg border border-navy-200 bg-white px-2.5 text-sm tabular-nums text-navy-900 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100 disabled:bg-navy-50 disabled:text-navy-400";

/** On/off row with a title and a line of explanation. */
export function SwitchRow({ title, hint, checked, onChange }: { title: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-navy-100 p-3.5">
      <span>
        <span className="block text-sm font-semibold text-navy-900">{title}</span>
        <span className="mt-0.5 block text-xs text-navy-500">{hint}</span>
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
        <span className="h-6 w-11 rounded-full bg-navy-200 transition peer-checked:bg-primary-700 peer-focus-visible:ring-4 peer-focus-visible:ring-primary-100" />
        <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

/** A pill that is on (chosen) or off. */
export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition",
        on ? "bg-primary-700 text-white ring-primary-700" : "bg-white text-navy-600 ring-navy-200 hover:bg-navy-50",
      )}
    >
      {children}
    </button>
  );
}

function toggle(list: number[], id: number): number[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/** The same checks as the server: bands cover 0–100% once each; tiers need points per level. */
export function check(rules: BadgeRules): Record<string, string> {
  const er: Record<string, string> = {};
  const covered = new Array<number>(101).fill(0);
  rules.points.forEach((b, i) => {
    if (b.max < b.min) er[`points.${i}.max`] = "“To” must be at least “From”.";
    for (let p = Math.max(0, b.min); p <= Math.min(100, b.max); p++) covered[p]++;
  });
  if (!Object.keys(er).length) {
    const overlap = covered.findIndex((n) => n > 1);
    const missing = covered.findIndex((n) => n === 0);
    if (overlap >= 0) er.points = `Two bands both include ${overlap}%. Each percentage can be in one band only.`;
    else if (missing >= 0) er.points = `No band includes ${missing}%. The bands must cover 0 to 100%.`;
  }
  rules.tiers.forEach((t, i) => {
    const last = i === rules.tiers.length - 1;
    if (!t.name.trim()) er[`tiers.${i}.name`] = "Enter a name.";
    if ((!last || t.levels > 1) && !(t.step && t.step >= 1)) er[`tiers.${i}.step`] = "Enter the points per level.";
  });
  return er;
}

/** Tier starts recalculated from levels × points per level (the server does the same). */
export function withStarts(rules: BadgeRules): BadgeRules {
  let from = 0;
  const tiers = rules.tiers.map((t, i) => {
    const start = i === 0 ? 0 : from;
    from = start + t.levels * Math.max(1, t.step ?? 1);
    return { ...t, from: start };
  });
  return { ...rules, tiers };
}

/** Classes, entrance exams, free tests and plans that earn points. */
export function WhoEarns({ form, data, set }: { form: BadgeRules; data: BadgeAdminData; set: (p: Partial<BadgeRules>) => void }) {
  const { classes, exams, plans } = data.options;
  // Plans grouped by their class / exam; courses that earn points first.
  const groups = useMemo(() => {
    const map = new Map<string, { course: string; earns: boolean; items: typeof plans }>();
    for (const p of plans) {
      const course = p.course ?? (p.category === "class" ? "Class" : "Entrance");
      const earns = p.category === "class" ? p.classLevel != null && form.classLevels.includes(p.classLevel) : p.examId != null && form.examIds.includes(p.examId);
      const g = map.get(course) ?? { course, earns, items: [] };
      g.items.push(p);
      map.set(course, g);
    }
    return [...map.values()].sort((a, b) => Number(b.earns) - Number(a.earns));
  }, [plans, form.classLevels, form.examIds]);

  return (
    <Card>
      <CardHeader title="Who earns points" subtitle="Only tests that match all of these earn points." />
      <CardBody className="space-y-5">
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-navy-900">Classes</p>
            <span className="flex gap-3 text-xs font-semibold">
              <button type="button" className="text-royal-700 hover:underline" onClick={() => set({ classLevels: classes.map((c) => c.level) })}>
                All
              </button>
              <button type="button" className="text-navy-500 hover:underline" onClick={() => set({ classLevels: [] })}>
                None
              </button>
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {classes.map((c) => (
              <Chip key={c.level} on={form.classLevels.includes(c.level)} onClick={() => set({ classLevels: toggle(form.classLevels, c.level) })}>
                {c.name}
              </Chip>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-navy-900">Entrance exams</p>
          {exams.length ? (
            <div className="flex flex-wrap gap-1.5">
              {exams.map((e) => (
                <Chip key={e.id} on={form.examIds.includes(e.id)} onClick={() => set({ examIds: toggle(form.examIds, e.id) })}>
                  {e.name}
                </Chip>
              ))}
            </div>
          ) : (
            <p className="text-xs text-navy-400">No entrance exams yet.</p>
          )}
        </div>

        <SwitchRow
          title="Free tests earn points"
          hint="Tests taken without a plan (the free tests every student gets)."
          checked={form.freeTests}
          onChange={(v) => set({ freeTests: v })}
        />

        <div>
          <p className="mb-2 text-sm font-semibold text-navy-900">Tests taken with a plan</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              { v: true, title: "Every plan", hint: "Any paid plan earns points." },
              { v: false, title: "Only the plans I choose", hint: "Pick the plans below." },
            ].map((o) => (
              <label
                key={String(o.v)}
                className={cn("flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition", form.allPlans === o.v ? "border-primary-400 bg-primary-50/60" : "border-navy-100 hover:bg-navy-50/60")}
              >
                <input type="radio" name="allPlans" checked={form.allPlans === o.v} onChange={() => set({ allPlans: o.v })} className="mt-0.5 accent-primary-700" />
                <span>
                  <span className="block text-sm font-semibold text-navy-900">{o.title}</span>
                  <span className="block text-xs text-navy-500">{o.hint}</span>
                </span>
              </label>
            ))}
          </div>

          {!form.allPlans && (
            <div className="mt-3 max-h-[420px] space-y-3 overflow-y-auto rounded-xl border border-navy-100 p-3">
              {groups.map((g) => (
                <div key={g.course}>
                  <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-navy-400">
                    {g.course}
                    {!g.earns && <span className="normal-case tracking-normal text-amber-600">(this course doesn’t earn points)</span>}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {g.items.map((p) => (
                      <Chip key={p.id} on={form.planIds.includes(p.id)} onClick={() => set({ planIds: toggle(form.planIds, p.id) })}>
                        {p.name} · ₹{p.price.toLocaleString("en-IN")}
                        {!p.isActive && " (hidden)"}
                      </Chip>
                    ))}
                  </div>
                </div>
              ))}
              {!groups.length && <p className="text-xs text-navy-400">No plans yet.</p>}
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}

/** Percentage bands → points. */
export function PointBands({ bands, errors, onChange }: { bands: PointBand[]; errors: Record<string, string>; onChange: (b: PointBand[]) => void }) {
  const edit = (i: number, k: keyof PointBand, v: string) => onChange(bands.map((b, j) => (j === i ? { ...b, [k]: v === "" ? 0 : Math.round(Number(v)) } : b)));
  return (
    <Card>
      <CardHeader title="Points per test" subtitle="The test’s final percentage, rounded to a whole number, picks the band. Bands must cover 0–100% once each." />
      <CardBody>
        <div className="overflow-hidden rounded-xl border border-navy-100">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-[11px] uppercase tracking-[0.1em] text-navy-500">
              <tr>
                <th className="px-3 py-2.5 font-semibold">From %</th>
                <th className="px-3 py-2.5 font-semibold">To %</th>
                <th className="px-3 py-2.5 font-semibold">Points</th>
                <th className="w-10 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-100">
              {bands.map((b, i) => (
                <tr key={i}>
                  <td className="px-3 py-2">
                    <input type="number" min={0} max={100} value={b.min} onChange={(e) => edit(i, "min", e.target.value)} className={numInput} aria-label={`Band ${i + 1} from percent`} />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={b.max}
                      onChange={(e) => edit(i, "max", e.target.value)}
                      className={cn(numInput, errors[`points.${i}.max`] && "border-danger-400")}
                      aria-label={`Band ${i + 1} to percent`}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input type="number" min={0} max={1000} value={b.points} onChange={(e) => edit(i, "points", e.target.value)} className={numInput} aria-label={`Band ${i + 1} points`} />
                  </td>
                  <td className="px-2 py-2 text-right">
                    <button
                      type="button"
                      disabled={bands.length <= 1}
                      onClick={() => onChange(bands.filter((_, j) => j !== i))}
                      className="grid h-8 w-8 place-items-center rounded-lg text-navy-400 transition hover:bg-danger-50 hover:text-danger-600 disabled:opacity-40"
                      aria-label={`Remove band ${i + 1}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {(errors.points || Object.entries(errors).find(([k]) => k.startsWith("points."))) && (
          <p className="mt-2 text-xs font-medium text-danger-600">{errors.points ?? Object.entries(errors).find(([k]) => k.startsWith("points."))?.[1]}</p>
        )}
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          leftIcon={<Plus className="h-3.5 w-3.5" />}
          disabled={bands.length >= 20}
          onClick={() => onChange([...bands, { min: 0, max: 0, points: 0 }])}
        >
          Add band
        </Button>
      </CardBody>
    </Card>
  );
}

/** Badge tiers: name, number of levels, points per level, colour; the start of each is worked out. */
export function TierTable({ form, data, errors, set }: { form: BadgeRules; data: BadgeAdminData; errors: Record<string, string>; set: (p: Partial<BadgeRules>) => void }) {
  const edit = (i: number, patch: Partial<BadgeRules["tiers"][number]>) => set({ tiers: form.tiers.map((t, j) => (j === i ? { ...t, ...patch } : t)) });
  return (
    <Card>
      <CardHeader title="Badge levels" subtitle="Each badge starts where the one before ends (levels × points per level). Points add up for life and are never taken away." />
      <CardBody className="space-y-2.5">
        {form.tiers.map((t, i) => {
          const last = i === form.tiers.length - 1;
          const next = form.tiers[i + 1];
          const range = next ? `${t.from.toLocaleString("en-IN")} – ${(next.from - 1).toLocaleString("en-IN")} pts` : `${t.from.toLocaleString("en-IN")}+ pts`;
          const students = data.stats.byTier[t.key] ?? 0;
          return (
            <div key={t.key} className="rounded-xl border border-navy-100 p-3">
              <div className="flex items-center gap-3">
                {t.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={t.image} alt="" className="h-11 w-11 shrink-0 object-contain" />
                ) : (
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-navy-50">
                    <Award className="h-5 w-5" style={{ color: t.color ?? undefined }} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold" style={{ color: t.color ?? undefined }}>
                    {t.levels > 1 ? `${t.name} 1 – ${t.name} ${t.levels}` : t.name}
                  </p>
                  <p className="text-xs text-navy-500">
                    {range} · {students} student{students === 1 ? "" : "s"}
                  </p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">
                  Name
                  <input
                    value={t.name}
                    maxLength={30}
                    onChange={(e) => edit(i, { name: e.target.value })}
                    className={cn(numInput, "mt-1 font-sans normal-case tracking-normal", errors[`tiers.${i}.name`] && "border-danger-400")}
                  />
                </label>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">
                  Levels
                  <input type="number" min={1} max={10} value={t.levels} onChange={(e) => edit(i, { levels: Math.min(10, Math.max(1, Math.round(Number(e.target.value) || 1))) })} className={cn(numInput, "mt-1")} />
                </label>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">
                  Points per level
                  <input
                    type="number"
                    min={1}
                    value={last && t.levels === 1 ? "" : t.step ?? ""}
                    placeholder={last && t.levels === 1 ? "Top badge" : ""}
                    disabled={last && t.levels === 1}
                    onChange={(e) => edit(i, { step: e.target.value === "" ? null : Math.max(1, Math.round(Number(e.target.value))) })}
                    className={cn(numInput, "mt-1", errors[`tiers.${i}.step`] && "border-danger-400")}
                  />
                </label>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">
                  Colour
                  <input type="color" value={t.color ?? "#1E3A8A"} onChange={(e) => edit(i, { color: e.target.value.toUpperCase() })} className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-navy-200 bg-white p-1" />
                </label>
              </div>
              {(errors[`tiers.${i}.step`] || errors[`tiers.${i}.name`]) && <p className="mt-1.5 text-xs font-medium text-danger-600">{errors[`tiers.${i}.step`] ?? errors[`tiers.${i}.name`]}</p>}
            </div>
          );
        })}
      </CardBody>
    </Card>
  );
}
