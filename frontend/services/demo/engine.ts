/**
 * DEMO MIRROR of the backend services:
 *  - backend/app/Services/AdaptiveEngine/*   (difficulty mix per scope)
 *  - backend/app/Services/Testing/TestGenerationService.php
 *  - backend/app/Services/Scoring/*          (grading + skill score)
 * Kept intentionally small. The PHP implementation is the source of truth.
 */
import type { AdaptiveEngineConfig } from "@/types/adaptive";
import type { TestSelection } from "@/types/catalog";
import type { Difficulty, OptionKey } from "@/types/test";
import type { TestResult, TopicPerformance } from "@/types/result";
import type { MasteryLevel, SkillComponentWeights } from "@/types/skill";
import { canonicalOf, findSubject, findTopic, subtopicName, topicNameOfSubtopic } from "./catalog.data";
import { generatePool, hashString, mulberry32, type QuestionRecord, type Rng } from "./questions.data";
import type { DemoDB, ServerAttempt, ServerQuestion } from "./db";
import { demoRules as TEST_DEFAULTS } from "./rules";

export const ADAPTIVE_CONFIG: AdaptiveEngineConfig = {
  minSampleSize: 200,
  minUniqueStudents: 20,
  increaseThreshold: 0.75,
  decreaseThreshold: 0.45,
  maxStep: 0.1,
  windowDays: 30,
  personalWeight: 0.3,
  strategy: "threshold",
};

export const SKILL_WEIGHTS: SkillComponentWeights = { accuracy: 0.3, difficulty: 0.45, consistency: 0.15, speed: 0.1 };
export const DIFFICULTY_WEIGHT: Record<Difficulty, number> = { easy: 1, medium: 1.5, hard: 2.2 };
const BASE_MIX: Record<Difficulty, number> = { easy: 0.3, medium: 0.5, hard: 0.2 };
const TARGET_SECONDS_PER_QUESTION = 72;

export function scopeKey(sel: TestSelection): string {
  const head = sel.category === "class" ? `class:${sel.classId}` : `exam:${sel.examId}`;
  return [head, sel.subjectId, sel.topicId, sel.subtopicId].join("|");
}

/** Shift probability mass between easy and hard buckets by `step`. */
export function shiftMix(mix: Record<Difficulty, number>, direction: 1 | -1, step: number): Record<Difficulty, number> {
  const out = { ...mix };
  const from: Difficulty = direction === 1 ? "easy" : "hard";
  const to: Difficulty = direction === 1 ? "hard" : "easy";
  const move = Math.min(step, Math.max(0, out[from] - 0.1)); // keep ≥10% in every bucket
  out[from] -= move;
  out[to] += move / 2;
  out.medium += move / 2;
  return out;
}

export function scopeRecommendation(db: DemoDB, key: string, cfg = ADAPTIVE_CONFIG) {
  const s = db.scopeStats[key];
  if (!s || s.answered < cfg.minSampleSize || s.students.length < cfg.minUniqueStudents) return { rec: "insufficient_data" as const, mix: BASE_MIX, rate: s ? s.correct / Math.max(1, s.answered) : 0 };
  const rate = s.correct / s.answered;
  if (rate > cfg.increaseThreshold) return { rec: "increase" as const, mix: shiftMix(BASE_MIX, 1, cfg.maxStep), rate };
  if (rate < cfg.decreaseThreshold) return { rec: "decrease" as const, mix: shiftMix(BASE_MIX, -1, cfg.maxStep), rate };
  return { rec: "hold" as const, mix: BASE_MIX, rate };
}

/** Personal mastery (0..1) of a subtopic, or null if the student has too little data. */
function personalMastery(db: DemoDB, userId: string, subtopicId: string): number | null {
  let answered = 0;
  let correct = 0;
  for (const a of Object.values(db.attempts)) {
    if (a.userId !== userId || a.status === "in_progress") continue;
    a.questions.forEach((q, i) => {
      if (q.subtopicId !== subtopicId) return;
      const sel = a.answers[i]?.selected;
      if (!sel) return;
      answered++;
      if (sel === q.correctKey) correct++;
    });
  }
  return answered >= 20 ? correct / answered : null;
}

function shuffle<T>(arr: T[], rng: Rng): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/**
 * Build a 50-question paper:
 * 1. Determine the difficulty mix (scope stats → personal adjustment).
 * 2. Pull from the selected subtopic first, then sibling subtopics, then the rest of the subject.
 * 3. Shuffle option order per attempt.
 */
export function generatePaper(db: DemoDB, sel: TestSelection, userId: string, seed: number): ServerQuestion[] {
  const total = TEST_DEFAULTS.totalQuestions;
  const rng = mulberry32(seed);
  const key = scopeKey(sel);
  let { mix } = scopeRecommendation(db, key);
  const pm = sel.subtopicId ? personalMastery(db, userId, sel.subtopicId) : null;
  if (pm !== null) {
    if (pm > ADAPTIVE_CONFIG.increaseThreshold) mix = shiftMix(mix, 1, ADAPTIVE_CONFIG.maxStep * ADAPTIVE_CONFIG.personalWeight * 2);
    else if (pm < ADAPTIVE_CONFIG.decreaseThreshold) mix = shiftMix(mix, -1, ADAPTIVE_CONFIG.maxStep * ADAPTIVE_CONFIG.personalWeight * 2);
  }

  const subject = findSubject(sel.subjectId);
  const topic = findTopic(sel.subjectId, sel.topicId);
  const order: string[] = [];
  if (sel.subtopicId) order.push(sel.subtopicId);
  topic?.subtopics.forEach((s) => !order.includes(s.id) && order.push(s.id));
  subject?.topics.forEach((t) => t.subtopics.forEach((s) => !order.includes(s.id) && order.push(s.id)));

  const pools: QuestionRecord[] = [];
  const seen = new Set<string>();
  for (const st of order) {
    for (const q of generatePool(st, 40, seed + hashString(st))) {
      if (!seen.has(q.id)) {
        seen.add(q.id);
        pools.push(q);
      }
    }
    if (pools.length >= total * 3) break;
  }

  // Priority: questions from the chosen subtopic first.
  const rank = (q: QuestionRecord) => order.indexOf(q.subtopicId);
  const byDiff = (d: Difficulty) => shuffle(pools.filter((q) => q.difficulty === d), rng).sort((a, b) => rank(a) - rank(b));
  const target: Record<Difficulty, number> = {
    easy: Math.round(total * mix.easy),
    hard: Math.round(total * mix.hard),
    medium: 0,
  };
  target.medium = total - target.easy - target.hard;

  const chosen: QuestionRecord[] = [];
  (["easy", "medium", "hard"] as Difficulty[]).forEach((d) => chosen.push(...byDiff(d).slice(0, target[d])));
  if (chosen.length < total) {
    const rest = shuffle(pools.filter((q) => !chosen.includes(q)), rng).sort((a, b) => rank(a) - rank(b));
    chosen.push(...rest.slice(0, total - chosen.length));
  }

  // Easy → hard progression within the paper.
  const diffOrder: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };
  const paper = shuffle(chosen, rng).sort((a, b) => diffOrder[a.difficulty] - diffOrder[b.difficulty]);

  const keys: OptionKey[] = ["A", "B", "C", "D"];
  return paper.map((q, i) => {
    const idx = shuffle([0, 1, 2, 3], rng);
    const options = idx.map((oi, k) => ({ key: keys[k] as OptionKey, text: q.options[oi] as string }));
    const correctKey = keys[idx.indexOf(0)] as OptionKey;
    const c = canonicalOf(q.subtopicId);
    return {
      ...q,
      number: i + 1,
      options,
      correctKey,
      topicName: c ? topicNameOfSubtopic(q.subtopicId) : "General",
      subtopicName: subtopicName(q.subtopicId),
    };
  });
}

function stdev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = xs.reduce((s, x) => s + x, 0) / xs.length;
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length);
}

export function masteryLevel(pct: number): MasteryLevel {
  if (pct < 35) return "beginner";
  if (pct < 55) return "developing";
  if (pct < 70) return "proficient";
  if (pct < 85) return "advanced";
  return "expert";
}

export interface SkillComponents {
  difficulty: number;
  accuracy: number;
  speed: number;
  consistency: number;
  testSkill: number;
}

/** Skill score for one attempt (0..1000) – see apis/performance/skill-score.md. */
export function skillForAttempt(a: ServerAttempt, previousAccuracies: number[]): SkillComponents {
  let wSum = 0;
  let wCorrect = 0;
  let attempted = 0;
  let correct = 0;
  a.questions.forEach((q, i) => {
    const w = DIFFICULTY_WEIGHT[q.difficulty];
    wSum += w;
    const sel = a.answers[i]?.selected;
    if (sel) {
      attempted++;
      if (sel === q.correctKey) {
        correct++;
        wCorrect += w;
      }
    }
  });
  const difficulty = wSum ? wCorrect / wSum : 0;
  const accuracy = attempted ? correct / attempted : 0;
  const timeTaken = (new Date(a.submittedAt ?? a.expiresAt).getTime() - new Date(a.startedAt).getTime()) / 1000;
  const speed = attempted ? Math.min(1, TARGET_SECONDS_PER_QUESTION / Math.max(1, timeTaken / attempted)) : 0;
  const accs = [...previousAccuracies.slice(-4), accuracy * 100];
  const consistency = accs.length < 2 ? 0.6 : Math.max(0, Math.min(1, 1 - stdev(accs) / 50));
  const w = SKILL_WEIGHTS;
  const testSkill = 1000 * (w.difficulty * difficulty + w.accuracy * accuracy + w.speed * speed + w.consistency * consistency);
  return { difficulty, accuracy, speed, consistency, testSkill };
}

export const SKILL_EMA_ALPHA = 0.3;

/** Grade an attempt and update scope statistics. Mutates db. */
export function gradeAttempt(db: DemoDB, a: ServerAttempt, auto: boolean): TestResult {
  const pos = TEST_DEFAULTS.marksPerQuestion;
  const neg = TEST_DEFAULTS.negativeMarks;
  let correct = 0;
  let incorrect = 0;
  const topicMap = new Map<string, TopicPerformance>();
  const diffMap = new Map<Difficulty, { correct: number; total: number }>();
  const key = scopeKey(a.selection);
  const stat = (db.scopeStats[key] ??= { answered: 0, correct: 0, students: [] });

  a.questions.forEach((q, i) => {
    const sel = a.answers[i]?.selected ?? null;
    const tp = topicMap.get(q.subtopicName) ?? { topic: q.subtopicName, subtopic: q.subtopicName, correct: 0, incorrect: 0, unattempted: 0, accuracy: 0 };
    const dp = diffMap.get(q.difficulty) ?? { correct: 0, total: 0 };
    dp.total++;
    if (!sel) tp.unattempted++;
    else if (sel === q.correctKey) {
      correct++;
      tp.correct++;
      dp.correct++;
    } else {
      incorrect++;
      tp.incorrect++;
    }
    if (sel) {
      stat.answered++;
      if (sel === q.correctKey) stat.correct++;
    }
    topicMap.set(q.subtopicName, tp);
    diffMap.set(q.difficulty, dp);
  });
  if (!stat.students.includes(a.userId)) stat.students.push(a.userId);

  const topicPerformance = [...topicMap.values()]
    .map((t) => ({ ...t, accuracy: t.correct + t.incorrect ? Math.round((t.correct / (t.correct + t.incorrect)) * 100) : 0 }))
    .sort((x, y) => y.correct + y.incorrect + y.unattempted - (x.correct + x.incorrect + x.unattempted));

  const attempted = correct + incorrect;
  const accuracy = attempted ? Math.round((correct / attempted) * 1000) / 10 : 0;

  const progression: { label: string; accuracy: number }[] = [];
  for (let b = 0; b < a.questions.length; b += 10) {
    let c = 0;
    let t = 0;
    for (let i = b; i < Math.min(b + 10, a.questions.length); i++) {
      const sel = a.answers[i]?.selected;
      if (sel) {
        t++;
        if (sel === a.questions[i]?.correctKey) c++;
      }
    }
    progression.push({ label: `Q${b + 1}–${Math.min(b + 10, a.questions.length)}`, accuracy: t ? Math.round((c / t) * 100) : 0 });
  }

  const prev = Object.values(db.attempts)
    .filter((x) => x.userId === a.userId && x.result && x.id !== a.id)
    .sort((x, y) => (x.submittedAt ?? "").localeCompare(y.submittedAt ?? ""));
  const comp = skillForAttempt(a, prev.map((p) => p.result?.accuracy ?? 0));
  const user = db.users.find((u) => u.id === a.userId);
  const before = user?.skillScore ?? null;
  const overall = Math.round(before === null ? comp.testSkill : before * (1 - SKILL_EMA_ALPHA) + comp.testSkill * SKILL_EMA_ALPHA);
  if (user) {
    user.skillScore = overall;
    user.profile.testsCompleted = prev.length + 1;
  }

  const eligible = topicPerformance.filter((t) => t.correct + t.incorrect >= 3);
  const strengths = eligible.filter((t) => t.accuracy >= 70).map((t) => t.topic).slice(0, 4);
  const improvements = topicPerformance
    .filter((t) => (t.correct + t.incorrect >= 3 && t.accuracy < 55) || t.unattempted >= 4)
    .map((t) => t.topic)
    .filter((t) => !strengths.includes(t))
    .slice(0, 4);

  const submittedAt = a.submittedAt ?? new Date().toISOString();
  const timeTakenSeconds = Math.round((new Date(submittedAt).getTime() - new Date(a.startedAt).getTime()) / 1000);

  return {
    attemptId: a.id,
    title: a.title,
    labels: a.labels,
    status: auto ? "auto_submitted" : "submitted",
    score: correct * pos - incorrect * neg,
    maxScore: a.questions.length * pos,
    correct,
    incorrect,
    unattempted: a.questions.length - attempted,
    accuracy,
    timeTakenSeconds: Math.min(timeTakenSeconds, a.durationMinutes * 60),
    durationSeconds: a.durationMinutes * 60,
    skillScore: overall,
    skillScoreDelta: before === null ? null : overall - before,
    percentile: null,
    topicPerformance,
    difficultyPerformance: (["easy", "medium", "hard"] as Difficulty[]).map((d) => ({ difficulty: d, ...(diffMap.get(d) ?? { correct: 0, total: 0 }) })),
    progression,
    strengths,
    improvements,
    submittedAt,
  };
}
