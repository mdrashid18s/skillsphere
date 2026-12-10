import type { ReactNode } from "react";
import { Atom, BookOpen, Calculator, Code2, Dna, FlaskConical, Globe, Microscope, Sigma } from "lucide-react";

/*
 * A subject's icon and colours (onboarding, PYQ page …): Hindi "अ", Urdu "ا", Sanskrit "सं", English "Aa",
 * an atom for Physics, a flask for Chemistry, and so on; other subjects get their catalog icon.
 */

const SUBJECT_ICON = {
  atom: Atom,
  flask: FlaskConical,
  sigma: Sigma,
  dna: Dna,
  microscope: Microscope,
  book: BookOpen,
} as const;

const FALLBACK_CHIPS = [
  "bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-200/80",
  "bg-purple-50 text-purple-600 ring-1 ring-inset ring-purple-200/80",
  "bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-200/80",
  "bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200/80",
  "bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200/80",
];

export function subjectVisual(sub: { name: string; icon?: string | null }, index = 0): { chip: string; icon: ReactNode } {
  const n = sub.name.toLowerCase();
  if (n.includes("hindi")) {
    return {
      chip: "bg-orange-50 text-orange-600 ring-1 ring-inset ring-orange-200/80",
      icon: <span translate="no" className="font-display text-[18px] font-bold leading-none">अ</span>,
    };
  }
  if (n.includes("urdu")) {
    return {
      chip: "bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200/80",
      icon: <span translate="no" className="font-display text-[21px] font-bold leading-none">ا</span>,
    };
  }
  if (n.includes("sanskrit")) {
    return {
      chip: "bg-rose-50 text-rose-600 ring-1 ring-inset ring-rose-200/80",
      icon: <span translate="no" className="font-display text-[16px] font-bold leading-none">सं</span>,
    };
  }
  if (n.includes("english")) {
    return {
      chip: "bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-200/80",
      icon: <span translate="no" className="font-display text-[15px] font-bold tracking-tight leading-none">Aa</span>,
    };
  }
  if (n.includes("phys") || sub.icon === "atom") {
    return { chip: "bg-sky-50 text-sky-600 ring-1 ring-inset ring-sky-200/80", icon: <Atom className="h-[18px] w-[18px]" /> };
  }
  if (n.includes("chem") || sub.icon === "flask") {
    return { chip: "bg-purple-50 text-purple-600 ring-1 ring-inset ring-purple-200/80", icon: <FlaskConical className="h-[18px] w-[18px]" /> };
  }
  if (n.includes("math") || n.includes("stat") || n.includes("account") || sub.icon === "sigma") {
    const Icon = sub.icon === "sigma" ? Sigma : Calculator;
    return { chip: "bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-200/80", icon: <Icon className="h-[18px] w-[18px]" /> };
  }
  if (n.includes("bio") || n.includes("botan") || n.includes("zool") || sub.icon === "dna") {
    return { chip: "bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200/80", icon: <Dna className="h-[18px] w-[18px]" /> };
  }
  if (n.includes("sci") || sub.icon === "microscope") {
    return { chip: "bg-teal-50 text-teal-600 ring-1 ring-inset ring-teal-200/80", icon: <Microscope className="h-[18px] w-[18px]" /> };
  }
  if (/\b(computer|coding|it|informatics|programming)\b/.test(n)) {
    return { chip: "bg-cyan-50 text-cyan-700 ring-1 ring-inset ring-cyan-200/80", icon: <Code2 className="h-[18px] w-[18px]" /> };
  }
  if (n.includes("social") || n.includes("sst") || n.includes("geo") || n.includes("hist") || n.includes("civics") || n.includes("econ") || n.includes("gk") || n.includes("general")) {
    return { chip: "bg-amber-50 text-amber-600 ring-1 ring-inset ring-amber-200/80", icon: <Globe className="h-[18px] w-[18px]" /> };
  }
  const Fallback = SUBJECT_ICON[(sub.icon ?? "") as keyof typeof SUBJECT_ICON] ?? BookOpen;
  return { chip: FALLBACK_CHIPS[index % FALLBACK_CHIPS.length], icon: <Fallback className="h-[18px] w-[18px]" /> };
}
