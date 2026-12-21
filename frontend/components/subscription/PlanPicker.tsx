"use client";

import { useMemo, useState } from "react";
import {
  Atom,
  Award,
  BookOpen,
  Check,
  Clock,
  Crown,
  FileText,
  GraduationCap,
  Microscope,
  PlayCircle,
  Rocket,
  Sparkles,
  Target,
  Trophy,
  X,
} from "lucide-react";
import type { Plan, PlanCategory, Subscription } from "@/types/subscription";
import { inr } from "@/services/subscription.service";
import { Button, ButtonLink } from "@/components/common/Button";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { useAuth } from "@/contexts/AuthContext";
import { useCart } from "@/contexts/CartContext";
import { ShoppingCart } from "lucide-react";
import { cn } from "@/utils/cn";

/** Short label of the stage a class belongs to. */
const stage = (level: number | null) => (level == null ? "" : level <= 5 ? "Primary" : level <= 8 ? "Middle school" : level <= 10 ? "Secondary" : "Senior secondary");

/** Visual thematic icon for an entrance exam or school class tier. */
function getPlanIcon(plan: Plan, tab: PlanCategory) {
  if (tab === "entrance") {
    const slug = (plan.scopeName || plan.name || "").toLowerCase();
    if (slug.includes("neet")) return Microscope;
    if (slug.includes("jee") || slug.includes("iit")) return Atom;
    if (slug.includes("bitsat")) return Rocket;
    if (slug.includes("cuet")) return Award;
    return Trophy;
  }
  const lvl = plan.classLevel ?? 1;
  if (lvl <= 5) return Sparkles;
  if (lvl <= 8) return BookOpen;
  if (lvl <= 10) return Target;
  return GraduationCap;
}

export function CategoryTabs({ value, onChange, counts }: { value: PlanCategory; onChange: (c: PlanCategory) => void; counts?: Record<PlanCategory, number> }) {
  // `short` is shown on small phones so each tab stays on one line.
  const tabs: { k: PlanCategory; label: string; short: string; icon: typeof Trophy }[] = [
    { k: "entrance", label: "Entrance exams", short: "Entrance", icon: Trophy },
    { k: "class", label: "Classes 1–12", short: "Class 1–12", icon: GraduationCap },
  ];
  return (
    // Phones: two equal halves across the width; tablets up: a compact pill.
    <div role="tablist" className="no-hover grid w-full grid-cols-2 rounded-2xl border border-navy-100 bg-white p-1 shadow-card sm:inline-flex sm:w-auto">
      {tabs.map((t) => (
        <button
          key={t.k}
          type="button"
          role="tab"
          aria-selected={value === t.k}
          onClick={() => onChange(t.k)}
          className={cn("flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2.5 text-sm font-semibold transition sm:gap-2 sm:px-5", value === t.k ? "bg-navy-900 text-white shadow-sm" : "text-navy-500 hover:text-navy-900")}
        >
          <t.icon className={cn("h-4 w-4 shrink-0", value === t.k ? "text-royal-300" : "")} />
          <span className="min-[400px]:hidden">{t.short}</span>
          <span className="hidden min-[400px]:inline">{t.label}</span>
          {/* "Classes 1–12" already says how many, so no count badge there. */}
          {counts && t.k !== "class" && <span className={cn("rounded-full px-1.5 text-[11px]", value === t.k ? "bg-white/15" : "bg-navy-50")}>{counts[t.k]}</span>}
        </button>
      ))}
    </div>
  );
}

/** The course a plan belongs to (one exam or one class). */
const courseKey = (p: Plan) => (p.examId ? `e${p.examId}` : p.classId ? `c${p.classId}` : `p${p.id}`);

/** Plans split by course (NEET, Class 8 …), each course's packages cheapest first, classes in order. */
function byCourse(plans: Plan[]): Plan[][] {
  const map = new Map<string, Plan[]>();
  for (const p of plans) {
    const k = courseKey(p);
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  const groups = [...map.values()].map((g) => [...g].sort((a, b) => a.price - b.price));
  return groups.sort((a, b) => (a[0].classLevel ?? 0) - (b[0].classLevel ?? 0));
}

/**
 * Cards on the plans grid: one per entrance exam, and one per school stage for classes
 * (Primary, Middle school, Secondary, Senior secondary). The class and the package
 * (Basic, Intermediate, Advance) are picked inside the card.
 */
function cardGroups(plans: Plan[], tab: PlanCategory): Plan[][] {
  if (tab !== "class") return byCourse(plans);
  const map = new Map<string, Plan[]>();
  for (const p of [...plans].sort((a, b) => (a.classLevel ?? 99) - (b.classLevel ?? 99))) {
    const k = stage(p.classLevel) || `p${p.id}`;
    map.set(k, [...(map.get(k) ?? []), p]);
  }
  return [...map.values()];
}

/** Words every plan name in the group starts with ("NEET Basic", "NEET Advance" → "NEET "). */
function commonPrefix(names: string[]): string {
  if (names.length < 2) return "";
  const words = names.map((n) => n.split(" "));
  const out: string[] = [];
  for (let i = 0; i < words[0].length - 1; i++) {
    const w = words[0][i];
    if (words.every((x) => x[i] === w && x.length > i + 1)) out.push(w);
    else break;
  }
  return out.length ? `${out.join(" ")} ` : "";
}

/** The package's own name inside its course card: "NEET Intermediate" → "Intermediate". */
export function tierLabel(p: Plan, group: Plan[]): string {
  const prefix = commonPrefix(group.map((x) => x.name));
  return prefix && p.name.startsWith(prefix) ? p.name.slice(prefix.length) : p.name;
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
  const groups = useMemo(() => cardGroups(plans.filter((p) => p.category === tab), tab), [plans, tab]);
  const courseCount = (c: PlanCategory) => new Set(plans.filter((p) => p.category === c).map(courseKey)).size;
  // Tab counts: exams, and classes (not the packages inside them).
  const counts = { entrance: courseCount("entrance"), class: courseCount("class") };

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
        <p className="mt-4 rounded-2xl border border-navy-100 bg-white p-6 text-center text-sm text-navy-500">No plans available here yet.</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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
  /** Tighter spacing (e.g. beside the course on the dashboard). */
  compact?: boolean;
}

/**
 * The one course (package) card used everywhere: landing pricing, the subscription page and the
 * student dashboard. A package the student has is marked "Your course" (light border); other
 * packages of a course they already have can't be requested again.
 */
/** The card's outline action fills theme navy while the pointer is anywhere on the card (or on the button). */
const CARD_HOVER_BUTTON =
  "transition hover:border-accent-400 hover:bg-accent-400 hover:text-white group-hover:border-accent-400 group-hover:bg-accent-400 group-hover:text-white group-hover:shadow-[0_10px_22px_-12px_rgba(28,37,65,0.8)]";

export function PlanCard({ group, tab, active, pending, highlightId, busy, onRequest, actionLabel, compact = false }: CardProps) {
  const { openAuthModal } = useAuthModal();
  const { user } = useAuth();
  const cart = useCart();
  const sameCourse = (s: Subscription, p: Plan) => (!!p.examId && s.examId === p.examId) || (!!p.classId && s.classId === p.classId);
  // The student's own package: by plan id, or by name within the course (a package keeps its name if the plan was re-created).
  const mineOf = (p: Plan) => active.find((s) => s.planId === p.id || (sameCourse(s, p) && s.planName === p.name));
  const courseOf = (p: Plan) => active.find((s) => s.planId === p.id || sameCourse(s, p));
  // Open on the student's own package, else the highlighted one, else a course they have, else the first.
  const [pickedId, setPickedId] = useState(() => (group.find(mineOf) ?? group.find((p) => p.id === highlightId) ?? group.find(courseOf) ?? group[0]).id);
  const picked = group.find((x) => x.id === pickedId) ?? group[0];
  // The card's courses (several classes on a stage card) and the picked course's packages.
  const courses = byCourse(group);
  const courseTiers = courses.find((c) => c.some((x) => x.id === picked.id)) ?? [picked];
  // Keep every package tier (Basic, Intermediate, Advance) toggleable even when a course is owned,
  // so Basic holders can switch to Intermediate / Advance and add the upgrade to cart.
  const owned = courseTiers.find(mineOf);
  const p = picked;
  const tiers = courseTiers;
  const manyCourses = courses.length > 1;
  const many = tiers.length > 1;
  const first = tiers[0];
  // Switching class keeps the same package level (Intermediate stays Intermediate).
  const pickCourse = (c: Plan[]) => setPickedId((c[tiers.indexOf(p)] ?? c[0]).id);
  const levels = group.map((x) => x.classLevel ?? 0);

  const mine = mineOf(p);
  // Another package of a course the student already has (Basic holders can upgrade to Intermediate / Advance for PYQs).
  const enrolled = !mine ? courseOf(p) : undefined;
  const canUpgrade = !!enrolled && enrolled.includesPyq === false && p.includesPyq !== false;
  const waiting = pending.find((s) => s.planId === p.id);
  const ownsCourse = !!mine || !!owned;
  const hot = !ownsCourse && group.some((x) => x.id === highlightId);
  const PlanIcon = getPlanIcon(first, tab);
  // A course card is named after the course; a single package keeps its own name.
  const courseName = first.scopeName || commonPrefix(tiers.map((x) => x.name)).trim() || first.name;
  const kind = tab === "class" ? stage(first.classLevel) : "Entrance exam";
  const cheapest = Math.min(...group.map((x) => x.price));
  const title = manyCourses ? kind || "Classes" : many ? courseName : p.name;
  // A course with package tabs (Basic / Intermediate / Advance) shows just its name: the tabs and price say the rest.
  const sub = manyCourses
    ? `Class ${Math.min(...levels)}–${Math.max(...levels)} · from ${inr(cheapest)}`
    : many
      ? ""
      : tab === "class"
        ? kind
        : p.scopeName && p.scopeName !== p.name
          ? p.scopeName
          : "Entrance exam";
  const startHref = tab === "entrance" ? `/test/start?category=entrance${p.examId ? `&examId=${p.examId}` : ""}` : `/test/start?category=class${p.classId ? `&classId=${p.classId}` : ""}`;

  return (
    <div
      data-card
      className={cn(
        "group relative flex flex-col rounded-3xl border bg-white shadow-card transition-all duration-200 hover:shadow-card-hover",
        compact ? "p-3.5" : "p-4",
        ownsCourse ? "border-accent-300 bg-accent-50/30" : hot ? "border-navy-900" : "border-navy-100 hover:border-navy-300",
      )}
    >
      {(ownsCourse || hot) && (
        <span
          className={cn(
            "absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider shadow-sm",
            ownsCourse ? "border border-accent-300 bg-white text-royal-800" : "bg-navy-900 text-white",
          )}
        >
          {ownsCourse ? "Your course" : "Recommended"}
        </span>
      )}
      <div className="flex items-center gap-3">
        {/* Theme navy tile: fills navy with a white icon when the card is hovered. */}
        <span className="tone-navy grid h-10 w-10 shrink-0 place-items-center rounded-xl icon-chip">
          <PlanIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[17px] font-bold leading-tight text-navy-900">{title}</p>
          {sub && <p className="mt-0.5 text-xs leading-snug text-navy-500">{sub}</p>}
        </div>
      </div>

      {many && (
        <div role="radiogroup" aria-label={`${courseName} packages`} className={cn("flex gap-1 rounded-xl bg-navy-50 p-1", compact ? "mt-2.5" : "mt-3")}>
          {tiers.map((x) => {
            const on = x.id === p.id;
            const owned = !!mineOf(x);
            return (
              <button
                key={x.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setPickedId(x.id)}
                className={cn(
                  // Each tab as wide as its name (so "Intermediate" isn't cut off), sharing what's left.
                  "relative min-w-0 flex-auto truncate rounded-lg px-1.5 py-1.5 text-[11px] font-semibold transition",
                  on ? "bg-accent-400 text-white shadow-[0_6px_14px_-8px_rgba(28,37,65,0.8)]" : "text-navy-500 hover:bg-white hover:text-navy-900",
                )}
              >
                {tierLabel(x, tiers)}
                {owned && <span className={cn("absolute right-1 top-1 h-2 w-2 rounded-full", on ? "bg-white" : "bg-accent-400")} aria-label="Your package" />}
              </button>
            );
          })}
        </div>
      )}

      {/* Price and tests on one line. */}
      <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-2", compact ? "mt-2.5" : "mt-3")}>
        <p className="font-display text-[26px] font-bold leading-none tracking-tight text-navy-900 tabular-nums">{inr(p.price)}</p>
        <p className="inline-flex items-center gap-1.5 rounded-full border border-accent-200/80 bg-accent-50/90 px-2.5 py-1 text-xs font-bold text-navy-800">
          <FileText className="h-3.5 w-3.5 text-royal-600" />
          {p.testCount ? `${p.testCount} tests` : "Unlimited tests"}
          {p.durationDays ? ` · ${p.durationDays} days` : ""}
        </p>
      </div>

      <ul className={cn("space-y-1.5 border-t border-navy-100 pt-2.5 text-xs text-navy-700", compact ? "my-2.5" : "my-3")}>
        {(p.features.length ? p.features.slice(0, 4) : ["Detailed result analysis"]).map((f) => (
          <li key={f} className="flex items-center gap-2">
            <span className="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-success-50 text-success-600">
              <Check className="h-2.5 w-2.5" strokeWidth={3} />
            </span>
            <span className="leading-tight text-xs text-navy-700" title={f}>{f}</span>
          </li>
        ))}
        {p.includesPyq === false && (
          <li className="flex items-center gap-2 text-navy-400">
            <span className="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-navy-100 text-navy-400">
              <X className="h-2.5 w-2.5" strokeWidth={3} />
            </span>
            <span className="leading-tight text-xs">No Previous Year Questions (PYQ)</span>
          </li>
        )}
      </ul>

      <div className="flex-1" />

      {/* Several classes on one card (Primary …): pick the class right above the button. */}
      {manyCourses && (
        <div className={compact ? "mb-2.5" : "mb-3"}>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-navy-400">Choose your class</p>
          <div role="radiogroup" aria-label="Class" className="mt-2 flex flex-wrap gap-1.5">
            {courses.map((c) => {
              const on = c.some((x) => x.id === p.id);
              const owned = c.some((x) => !!courseOf(x));
              return (
                <button
                  key={courseKey(c[0])}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={c[0].scopeName ?? `Class ${c[0].classLevel}`}
                  onClick={() => pickCourse(c)}
                  className={cn(
                    "relative grid h-8 min-w-8 place-items-center rounded-lg px-2 text-xs font-semibold tabular-nums ring-1 ring-inset transition",
                    on ? "bg-accent-400 text-white ring-accent-400" : "bg-white text-navy-700 ring-navy-200 hover:ring-navy-400",
                  )}
                >
                  {c[0].classLevel ?? c[0].scopeName}
                  {owned && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-accent-400" aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mine ? (
        <ButtonLink href={startHref} variant="accent" className="w-full h-10 font-bold shadow-soft" leftIcon={<PlayCircle className="h-4 w-4" />}>
          Start Tests {mine.testsLeft !== null ? `(${mine.testsLeft} left)` : ""}
        </ButtonLink>
      ) : enrolled && !canUpgrade ? (
        <p className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-accent-50 text-xs font-semibold text-royal-800">
          <Check className="h-3.5 w-3.5" /> You already have {enrolled.planName}
        </p>
      ) : waiting ? (
        // Shown only for a stuck online payment (or a manual request); failed and cancelled payments are not pending.
        <p
          className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-amber-50 text-xs font-semibold text-amber-800"
          title={waiting.awaiting === "payment" ? "Your payment is being confirmed by the bank. If it doesn’t go through, the money is returned." : undefined}
        >
          <Clock className="h-3.5 w-3.5" /> Awaiting approval
        </p>
      ) : onRequest && cart.has(p.id) ? (
        <ButtonLink href="/cart" variant="secondary" className="w-full h-10 font-bold" leftIcon={<ShoppingCart className="h-4 w-4" />}>
          In cart · Checkout
        </ButtonLink>
      ) : onRequest ? (
        <Button variant={hot ? "primary" : "outline"} className={cn("w-full h-10 font-bold", !hot && CARD_HOVER_BUTTON)} loading={busy === p.id} disabled={!!busy} onClick={() => void onRequest(p)}>
          {manyCourses ? `${actionLabel} · ${p.name}` : many ? `${actionLabel} · ${tierLabel(p, tiers)}` : canUpgrade ? `${actionLabel} · Upgrade` : actionLabel}
        </Button>
      ) : user ? (
        <ButtonLink
          href={`/subscription?plan=${p.id}`}
          variant="outline"
          className={cn("w-full h-10 font-bold", CARD_HOVER_BUTTON)}
        >
          {manyCourses ? `Get Access · ${p.name}` : many ? `Get Access · ${tierLabel(p, tiers)}` : `Get Access`}
        </ButtonLink>
      ) : (
        <Button variant="outline" className={cn("w-full h-10 font-bold", CARD_HOVER_BUTTON)} onClick={() => openAuthModal({ view: "signup" })}>
          Register now
        </Button>
      )}
    </div>
  );
}
