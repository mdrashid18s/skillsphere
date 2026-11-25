"use client";

import { useMemo, useState } from "react";
import { BookOpen, Check, Clock, Crown, FileText, GraduationCap, Trophy } from "lucide-react";
import type { Plan, PlanCategory, Subscription } from "@/types/subscription";
import { inr } from "@/services/subscription.service";
import { Button, ButtonLink } from "@/components/common/Button";
import { cn } from "@/utils/cn";

/** Short label of the stage a class belongs to. */
const stage = (level: number | null) => (level == null ? "" : level <= 5 ? "Primary" : level <= 8 ? "Middle school" : level <= 10 ? "Secondary" : "Senior secondary");

export function CategoryTabs({ value, onChange, counts }: { value: PlanCategory; onChange: (c: PlanCategory) => void; counts?: Record<PlanCategory, number> }) {
  const tabs: { k: PlanCategory; label: string; icon: typeof Trophy }[] = [
    { k: "entrance", label: "Entrance exams", icon: Trophy },
    { k: "class", label: "Classes 1–12", icon: GraduationCap },
  ];
  return (
    <div role="tablist" className="no-hover inline-flex rounded-2xl border border-navy-100 bg-white p-1 shadow-card">
      {tabs.map((t) => (
        <button
          key={t.k}
          role="tab"
          aria-selected={value === t.k}
          onClick={() => onChange(t.k)}
          className={cn("flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition sm:px-5", value === t.k ? "bg-navy-900 text-white shadow-sm" : "text-navy-500 hover:text-navy-900")}
        >
          <t.icon className={cn("h-4 w-4", value === t.k ? "text-accent-300" : "")} />
          {t.label}
          {counts && <span className={cn("rounded-full px-1.5 text-[11px]", value === t.k ? "bg-white/15" : "bg-navy-50")}>{counts[t.k]}</span>}
        </button>
      ))}
    </div>
  );
}

/** Same price, tests, validity and contents = one card. */
const offerKey = (p: Plan) => [p.price, p.testCount ?? "u", p.durationDays ?? "", p.features.join("|")].join("#");

/**
 * Class plans: neighbouring classes with the same offer are shown as one card ("Class 1–5"),
 * with the class picked inside the card. Entrance plans stay one card per exam.
 */
function groupPlans(plans: Plan[], tab: PlanCategory): Plan[][] {
  if (tab !== "class") return plans.map((p) => [p]);
  const sorted = [...plans].sort((a, b) => (a.classLevel ?? 99) - (b.classLevel ?? 99));
  const groups: Plan[][] = [];
  for (const p of sorted) {
    const last = groups[groups.length - 1];
    const prev = last?.[last.length - 1];
    if (prev && offerKey(prev) === offerKey(p) && (p.classLevel ?? 0) === (prev.classLevel ?? 0) + 1) last.push(p);
    else groups.push([p]);
  }
  return groups;
}

interface Props {
  plans: Plan[];
  /** Student view: their active and pending plans. */
  active?: Subscription[];
  pending?: Subscription[];
  /** Student view: request a plan. Landing view: omit and pass ctaHref. */
  onRequest?: (plan: Plan) => Promise<void>;
  ctaHref?: string;
  /** Plan to open on and highlight (e.g. after a locked test). */
  highlightId?: string | null;
  /** Button text for onRequest (e.g. "Buy now" when online payment is on). */
  actionLabel?: string;
}

/** Exam-wise plans: one plan per entrance exam and per class (grouped when classes share a price), in two tabs. */
export function PlanPicker({ plans, active = [], pending = [], onRequest, ctaHref, highlightId, actionLabel = "Choose plan" }: Props) {
  const highlighted = plans.find((p) => p.id === highlightId);
  const [tab, setTab] = useState<PlanCategory>(highlighted?.category ?? "entrance");
  const [busy, setBusy] = useState<string | null>(null);
  const groups = useMemo(() => groupPlans(plans.filter((p) => p.category === tab), tab), [plans, tab]);
  const counts = { entrance: plans.filter((p) => p.category === "entrance").length, class: plans.filter((p) => p.category === "class").length };

  const request = async (p: Plan) => {
    if (!onRequest) return;
    setBusy(p.id);
    try {
      await onRequest(p);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div className="flex justify-center">
        <CategoryTabs value={tab} onChange={setTab} counts={counts} />
      </div>
      {!groups.length ? (
        <p className="mt-6 rounded-2xl border border-navy-100 bg-white p-8 text-center text-sm text-navy-500">No plans available here yet.</p>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {groups.map((g) => (
            <PlanCard
              key={g.map((p) => p.id).join("-")}
              group={g}
              tab={tab}
              active={active}
              pending={pending}
              highlightId={highlightId}
              busy={busy}
              onRequest={onRequest ? request : undefined}
              ctaHref={ctaHref}
              actionLabel={actionLabel}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface CardProps {
  group: Plan[];
  tab: PlanCategory;
  active: Subscription[];
  pending: Subscription[];
  highlightId?: string | null;
  busy: string | null;
  onRequest?: (p: Plan) => Promise<void>;
  ctaHref?: string;
  actionLabel: string;
}

function PlanCard({ group, tab, active, pending, highlightId, busy, onRequest, ctaHref, actionLabel }: CardProps) {
  const ownedOf = (p: Plan) => active.find((s) => s.planId === p.id || (p.examId && s.examId === p.examId) || (p.classId && s.classId === p.classId));
  // Open on the highlighted class, else one the student already has, else the first.
  const [pickedId, setPickedId] = useState(() => (group.find((p) => p.id === highlightId) ?? group.find(ownedOf) ?? group[0]).id);
  const p = group.find((x) => x.id === pickedId) ?? group[0];
  const many = group.length > 1;
  const first = group[0];
  const last = group[group.length - 1];

  const mine = ownedOf(p);
  const waiting = pending.find((s) => s.planId === p.id);
  const hot = group.some((x) => x.id === highlightId);
  const Icon = tab === "entrance" ? Trophy : BookOpen;
  const title = many ? `Class ${first.classLevel}–${last.classLevel}` : p.name;
  const stages = Array.from(new Set(group.map((x) => stage(x.classLevel)))).join(" · ");
  const sub = tab === "class" ? stages : p.scopeName && p.scopeName !== p.name ? p.scopeName : "Entrance exam";

  return (
    <div
      data-card
      className={cn(
        "relative flex flex-col rounded-2xl border bg-white p-5 shadow-[0_1px_2px_rgba(24,32,47,0.04)] transition-colors duration-200",
        mine ? "border-accent-400" : hot ? "border-navy-900" : "border-navy-100 hover:border-navy-300",
      )}
    >
      {(mine || hot) && (
        <span className={cn("absolute -top-3 left-6 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider", mine ? "bg-accent-400 text-navy-900" : "bg-navy-900 text-white")}>
          {mine ? "Your plan" : "Recommended"}
        </span>
      )}
      <div className="flex items-center gap-3">
        <span className="grid h-9 min-w-9 shrink-0 place-items-center rounded-lg bg-navy-50 px-1.5 text-navy-800 ring-1 ring-inset ring-navy-100">
          {tab === "class" && first.classLevel ? (
            <span className="font-display text-sm font-bold tabular-nums">{many ? `${first.classLevel}–${last.classLevel}` : first.classLevel}</span>
          ) : (
            <Icon className="h-[18px] w-[18px]" />
          )}
        </span>
        <div className="min-w-0">
          <p className="font-display text-base font-semibold leading-tight text-navy-900">{title}</p>
          <p className="truncate text-xs text-navy-500">{sub}</p>
        </div>
      </div>

      <p className="mt-6 font-display text-[30px] font-bold leading-none tracking-tight text-navy-900 tabular-nums">
        {inr(p.price)}
        {many && <span className="ml-1.5 text-xs font-medium tracking-normal text-navy-400">per class</span>}
      </p>
      <p className="mt-2 inline-flex items-center gap-1.5 self-start rounded-full bg-navy-900 px-2.5 py-1 text-xs font-semibold text-white">
        <FileText className="h-3.5 w-3.5 text-accent-300" />
        {p.testCount ? `${p.testCount} tests` : "Unlimited tests"}
        {p.durationDays ? ` · ${p.durationDays} days` : ""}
      </p>

      <ul className="mt-5 space-y-2.5 border-t border-navy-100 pt-5 text-[13px] text-navy-600">
        {(p.features.length ? p.features : ["Detailed result analysis"]).map((f) => (
          <li key={f} className="flex items-start gap-2">
            <span className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-success-50 text-success-600">
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
            {f}
          </li>
        ))}
      </ul>

      {many && (
        <div className="mt-5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Choose your class</p>
          <div role="radiogroup" className="mt-2 flex flex-wrap gap-1.5">
            {group.map((x) => {
              const on = x.id === p.id;
              const owned = !!ownedOf(x);
              return (
                <button
                  key={x.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={x.name}
                  onClick={() => setPickedId(x.id)}
                  className={cn(
                    "relative grid h-8 min-w-8 place-items-center rounded-lg px-2 text-sm font-semibold tabular-nums ring-1 ring-inset transition",
                    on ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-navy-200 hover:ring-navy-400",
                  )}
                >
                  {x.classLevel}
                  {owned && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-accent-400" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-6 flex-1" />
      {mine ? (
        <p className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-accent-50 text-xs font-semibold text-accent-700">
          <Crown className="h-3.5 w-3.5" /> {many ? `${p.name}: ` : ""}
          {mine.testsLeft === null ? "Unlimited tests" : `${mine.testsLeft} tests left`}
        </p>
      ) : waiting ? (
        <p className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-navy-50 text-xs font-semibold text-navy-700">
          <Clock className="h-3.5 w-3.5" /> Awaiting approval
        </p>
      ) : onRequest ? (
        <Button variant={hot ? "primary" : "outline"} className="w-full" loading={busy === p.id} disabled={!!busy} onClick={() => void onRequest(p)}>
          {many ? `${actionLabel} · ${p.name}` : actionLabel}
        </Button>
      ) : (
        <ButtonLink href={ctaHref ?? "/signup"} variant="outline" className="w-full">
          Get started
        </ButtonLink>
      )}
    </div>
  );
}
