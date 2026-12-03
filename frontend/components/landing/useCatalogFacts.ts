"use client";

import { useEffect, useState } from "react";
import { publicCatalogService, type PublicCatalog } from "@/services/publicCatalog.service";
import { formatMinutes } from "@/utils/format";

const range = (levels: number[]) => {
  if (!levels.length) return "";
  const lo = Math.min(...levels);
  const hi = Math.max(...levels);
  return lo === hi ? `Class ${lo}` : `Class ${lo}–${hi}`;
};

/**
 * Facts for the marketing pages, taken from the database (classes, exams, free-test limit and
 * test rules), so anything the admin adds or changes shows up here without a code change.
 * Fallbacks are shown only until the data arrives (or if the API can't be reached).
 */
export function useCatalogFacts() {
  const [data, setData] = useState<PublicCatalog | null>(null);
  useEffect(() => {
    let alive = true;
    publicCatalogService
      .listShared()
      .then((d) => alive && setData(d))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const levels = data?.classes.map((c) => c.level) ?? [];
  const stages = ["Primary", "Middle school", "Secondary", "Senior secondary"]
    .map((s) => range(data?.classes.filter((c) => c.stage === s).map((c) => c.level) ?? []))
    .filter(Boolean);

  return {
    loaded: !!data,
    classRange: levels.length ? range(levels) : "Class 1–12",
    classChips: stages.length ? stages : ["Class 1–5", "Class 6–8", "Class 9–10", "Class 11–12"],
    examNames: data?.exams.map((e) => e.shortName) ?? ["NEET", "JEE Main", "JEE Advanced", "BITSAT"],
    examCount: data?.exams.length ?? 4,
    /** Exams as { id: slug, label: short name } (for pickers). */
    exams: data?.exams.map((e) => ({ id: e.slug, label: e.shortName })) ?? null,
    classLevels: levels.length ? [...levels].sort((a, b) => a - b) : null,
    /** Every class and exam with its page slug (for menus); null until loaded. */
    classList: data ? [...data.classes].sort((a, b) => a.level - b.level) : null,
    examList: data?.exams ?? null,
    freeTests: data?.freeTestLimit ?? 5,
    questions: data?.rules.totalQuestions ?? 50,
    minutes: data?.rules.durationMinutes ?? 60,
  };
}

/**
 * Fills {q} (questions per test), {m} (minutes), {free} (free tests), {classes} ("Class 1–12")
 * and {exams} ("NEET, JEE Main, JEE Advanced and BITSAT") in copy, from the database.
 */
export function useFillFacts() {
  const f = useCatalogFacts();
  const names = f.examNames;
  const exams = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names.join("");
  return (s: string) =>
    s
      .replaceAll("{q}", String(f.questions))
      .replaceAll("{m}", String(f.minutes))
      .replaceAll("{time}", formatMinutes(f.minutes))
      .replaceAll("{free}", String(f.freeTests))
      .replaceAll("{classes}", f.classRange)
      .replaceAll("{exams}", exams)
      .replaceAll("{examsDot}", names.join(" · "));
}
