import type { TestAccess } from "@/types/test";

/** Short badge text for the exam screen, e.g. "Free test · 4 left" or "NEET package · 119 left". */
export function accessBadge(a: TestAccess): string {
  if (a.paidWith === "free") return `Free test · ${a.freeRemaining} left`;
  return `${a.packageName ?? "Package"} · ${a.packageTestsLeft === null ? "unlimited" : `${a.packageTestsLeft} left`}`;
}

/** Toast after starting a test: what it used and what is left. */
export function accessToast(a: TestAccess): { title: string; body: string; last: boolean } {
  if (a.paidWith === "free") {
    if (a.freeRemaining === 0) return { title: "Last free test started", body: "This is your last free test. Please subscribe for more tests.", last: true };
    return { title: "Free test started", body: `${a.freeRemaining} of ${a.freeTestLimit} free tests left.`, last: false };
  }
  if (a.packageTestsLeft === 0) return { title: `Last ${a.packageName} test started`, body: "Your package has no tests left after this one. Please subscribe for more tests.", last: true };
  return { title: `${a.packageName} package test started`, body: a.packageTestsLeft === null ? "Unlimited tests in your package." : `${a.packageTestsLeft} of ${a.packageTestCount} package tests left.`, last: false };
}
