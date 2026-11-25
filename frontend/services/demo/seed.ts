/**
 * Seeds the demo store with two accounts:
 *   student@demo.skillsphere.app / Demo@1234  – has a realistic test history
 *   admin@demo.skillsphere.app   / Admin@1234 – super admin role
 * New sign-ups start empty, which exercises the first-time onboarding flow.
 */
import type { TestSelection } from "@/types/catalog";
import type { AnswerState, OptionKey } from "@/types/test";
import type { DemoDB, DemoUser, ServerAttempt } from "./db";
import { generatePaper, gradeAttempt } from "./engine";
import { labelsFor, titleFor } from "./labels";
import { findSubject } from "./catalog.data";
import { mulberry32 } from "./questions.data";

export const DEMO_STUDENT_EMAIL = "student@demo.skillsphere.app";
export const DEMO_ADMIN_EMAIL = "admin@demo.skillsphere.app";

function user(id: string, name: string, email: string, password: string, role: DemoUser["role"], createdDaysAgo: number): DemoUser {
  const createdAt = new Date(Date.now() - createdDaysAgo * 86400000).toISOString();
  return {
    id,
    name,
    email,
    mobile: "9876543210",
    role,
    emailVerifiedAt: createdAt,
    createdAt,
    password,
    skillScore: null,
    profile: { userId: id, avatarUrl: null, currentClass: 12, board: "CBSE", targetExam: "JEE Main", city: "Pune", testsCompleted: 0 },
  };
}

const HISTORY: { daysAgo: number; sel: TestSelection; ability: number }[] = [
  { daysAgo: 41, sel: { category: "class", classId: "class-12", boardId: "cbse", subjectId: "physics", topicId: "kinematics", subtopicId: "straight-line-motion" }, ability: 0.5 },
  { daysAgo: 36, sel: { category: "entrance", examId: "jee-main", subjectId: "mathematics", topicId: "algebra", subtopicId: "quadratic-equations" }, ability: 0.52 },
  { daysAgo: 31, sel: { category: "entrance", examId: "jee-main", subjectId: "chemistry", topicId: "mole-concept", subtopicId: "molar-mass" }, ability: 0.47 },
  { daysAgo: 26, sel: { category: "class", classId: "class-12", boardId: "cbse", subjectId: "physics", topicId: "laws-of-motion", subtopicId: "newtons-laws" }, ability: 0.58 },
  { daysAgo: 20, sel: { category: "entrance", examId: "jee-main", subjectId: "mathematics", topicId: "calculus", subtopicId: "differentiation" }, ability: 0.62 },
  { daysAgo: 15, sel: { category: "entrance", examId: "jee-main", subjectId: "chemistry", topicId: "atomic-structure", subtopicId: "bohr-model" }, ability: 0.6 },
  { daysAgo: 9, sel: { category: "entrance", examId: "jee-main", subjectId: "physics", topicId: "current-electricity", subtopicId: "ohms-law" }, ability: 0.68 },
  { daysAgo: 5, sel: { category: "entrance", examId: "jee-main", subjectId: "mathematics", topicId: "trigonometry", subtopicId: "trig-ratios" }, ability: 0.7 },
  { daysAgo: 2, sel: { category: "entrance", examId: "jee-main", subjectId: "physics", topicId: "kinematics", subtopicId: "projectile-motion" }, ability: 0.74 },
];

export function seedDemo(db: DemoDB): void {
  const student = user("u_demo_student", "Aarav Sharma", DEMO_STUDENT_EMAIL, "Demo@1234", "student", 45);
  const admin = user("u_demo_admin", "Priya Nair", DEMO_ADMIN_EMAIL, "Admin@1234", "super_admin", 120);
  admin.profile = { ...admin.profile, currentClass: null, board: null, targetExam: null };
  db.users.push(student, admin);

  HISTORY.forEach((h, idx) => {
    const seed = 1000 + idx * 97;
    const rng = mulberry32(seed);
    const questions = generatePaper(db, h.sel, student.id, seed);
    const pDiff = { easy: 0.18, medium: 0, hard: -0.2 };
    const answers: AnswerState[] = questions.map((q) => {
      const attempts = rng() < 0.9;
      const p = Math.max(0.05, Math.min(0.97, h.ability + pDiff[q.difficulty]));
      let selected: OptionKey | null = null;
      if (attempts) {
        if (rng() < p) selected = q.correctKey;
        else selected = q.options.filter((o) => o.key !== q.correctKey)[Math.floor(rng() * 3)]?.key ?? null;
      }
      return { questionId: q.id, selected, markedForReview: false, visited: true, timeSpent: 40 + Math.round(rng() * 60) };
    });
    const startedAt = new Date(Date.now() - h.daysAgo * 86400000 - 3600000 * (2 + idx % 5));
    const minutes = 42 + Math.round(rng() * 16);
    const attempt: ServerAttempt = {
      id: `att_seed_${idx + 1}`,
      userId: student.id,
      title: titleFor(h.sel),
      selection: h.sel,
      labels: labelsFor(h.sel),
      subjectName: findSubject(h.sel.subjectId)?.name ?? "",
      questions,
      answers,
      startedAt: startedAt.toISOString(),
      expiresAt: new Date(startedAt.getTime() + 60 * 60000).toISOString(),
      durationMinutes: 60,
      status: "submitted",
      submittedAt: new Date(startedAt.getTime() + minutes * 60000).toISOString(),
      result: null,
    };
    db.attempts[attempt.id] = attempt;
    attempt.result = gradeAttempt(db, attempt, false);
  });

  // Sample population aggregates (other students) so the adaptive engine has
  // enough data in some scopes to act on, and too little in others.
  const POP: [string, number, number, number][] = [
    ["exam:jee-main|physics|kinematics|projectile-motion", 2140, 0.81, 96],
    ["exam:jee-main|mathematics|calculus|differentiation", 1876, 0.62, 88],
    ["exam:neet|biology|genetics|mendelian-inheritance", 3310, 0.84, 140],
    ["exam:neet|chemistry|mole-concept|stoichiometry", 1290, 0.39, 71],
    ["class:class-10|mathematics|algebra|quadratic-equations", 940, 0.58, 52],
    ["class:class-12|physics|current-electricity|resistor-networks", 610, 0.41, 33],
    ["exam:jee-main|chemistry|chemical-bonding|vsepr", 150, 0.7, 12],
  ];
  for (const [key, answered, rate, students] of POP) {
    const s = (db.scopeStats[key] ??= { answered: 0, correct: 0, students: [] });
    s.answered += answered;
    s.correct += Math.round(answered * rate);
    for (let i = 0; i < students; i++) s.students.push(`pop_${i}`);
  }
}
