/**
 * DEMO ADAPTER – implements the same contract as the Laravel API (apis/*.md) entirely in the
 * browser so the product can be explored before the backend is deployed.
 * Enabled with NEXT_PUBLIC_DEMO_MODE=true. Nothing here is persisted to a server.
 */
import { ApiError } from "@/types/api";
import type { AuthSession, SigninPayload, SignupPayload, SignupResponse, User } from "@/types/auth";
import type { Board, EntranceExam, SchoolClass, Subject, Subtopic, TestCategory, TestSelection, Topic } from "@/types/catalog";
import type { AdminTestRules, AttemptListItem, SaveAnswerPayload, SaveAnswerResponse, TestAttempt, TestSummaryConfig } from "@/types/test";
import type { ReviewedQuestion, TestResult } from "@/types/result";
import type { DashboardSummary, RecommendedTest } from "@/types/dashboard";
import type { SkillScoreOverview, SubjectSkill, TopicMastery } from "@/types/skill";
import type { AdaptiveEngineConfig, DifficultyScopeStats } from "@/types/adaptive";
import type { AdminCatalog, AdminQuestion, AdminQuestionInput, AdminResultRow, AdminStudent, BulkImportRow, CatalogNode, CatalogPayloads, CatalogType, PlatformAnalytics, QuestionPayload } from "@/types/admin";
import { demoAdminCatalog, demoAdminCatalogSnapshot, demoDeleteCatalogItem, demoSaveCatalogItem } from "./adminCatalog";
import { demoRules, setDemoRules } from "./rules";
import { latency, loadDb, saveDb, uid, type DemoDB, type DemoUser, type ServerAttempt } from "./db";
import { seedDemo } from "./seed";
import { BOARDS, CLASSES, EXAMS, SUBJECTS, findSubject, findTopic, subjectIdsForClass, subjectIdsForExam, subtopicName } from "./catalog.data";
import { ADAPTIVE_CONFIG, DIFFICULTY_WEIGHT, SKILL_WEIGHTS, generatePaper, gradeAttempt, masteryLevel, scopeKey, scopeRecommendation, skillForAttempt } from "./engine";
import { labelsFor, titleFor } from "./labels";
import { generatePool } from "./questions.data";
import { tokenStore } from "../http";
import { demoRules as TEST_DEFAULTS } from "./rules";

const GRACE_MS = 5000;

const db = (): DemoDB => loadDb(seedDemo);

function publicUser(u: DemoUser): User {
  const { password: _p, profile: _pr, skillScore: _s, ...rest } = u;
  return rest;
}

function requireUser(): DemoUser {
  const token = tokenStore.get();
  const id = token ? db().tokens[token] : undefined;
  const u = db().users.find((x) => x.id === id);
  if (!u) throw new ApiError(401, { message: "Your session has expired. Please sign in again.", code: "unauthenticated" });
  return u;
}

function requireAdmin(): DemoUser {
  const u = requireUser();
  if (u.role === "student") throw new ApiError(403, { message: "You do not have permission to access the admin panel.", code: "forbidden" });
  return u;
}

function issueSession(u: DemoUser): AuthSession {
  const token = uid("tok");
  db().tokens[token] = u.id;
  saveDb();
  return { token, user: publicUser(u), profile: u.profile };
}

/* ================================================================ AUTH */

export const demoAuth = {
  async signup(p: SignupPayload): Promise<SignupResponse> {
    await latency(600);
    const d = db();
    const email = p.email.trim().toLowerCase();
    if (d.users.some((u) => u.email === email && u.emailVerifiedAt)) {
      throw new ApiError(422, { message: "Validation failed", errors: { email: ["An account with this email already exists."] } });
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    d.users = d.users.filter((u) => u.email !== email);
    const id = uid("u");
    d.users.push({
      id,
      name: p.name.trim(),
      email,
      mobile: p.mobile,
      role: "student",
      emailVerifiedAt: null,
      createdAt: new Date().toISOString(),
      password: p.password,
      skillScore: null,
      profile: { userId: id, avatarUrl: null, currentClass: null, board: null, targetExam: null, city: null, testsCompleted: 0 },
    });
    d.otps[email] = { code, expiresAt: Date.now() + 10 * 60000, attempts: 0, resendAt: Date.now() + 30000 };
    saveDb();
    return { email, resendAvailableIn: 30, demoOtp: code };
  },

  async verifyEmail(email: string, code: string): Promise<AuthSession> {
    await latency(700);
    const d = db();
    const key = email.trim().toLowerCase();
    const otp = d.otps[key];
    if (!otp) throw new ApiError(410, { message: "No pending verification. Please request a new code.", code: "otp_missing" });
    if (Date.now() > otp.expiresAt) throw new ApiError(410, { message: "This code has expired. Request a new one.", code: "otp_expired" });
    if (otp.attempts >= 5) throw new ApiError(429, { message: "Too many attempts. Request a new code.", code: "otp_locked" });
    if (otp.code !== code) {
      otp.attempts++;
      saveDb();
      throw new ApiError(422, { message: `Incorrect code. ${5 - otp.attempts} attempts left.`, code: "otp_invalid" });
    }
    const u = d.users.find((x) => x.email === key);
    if (!u) throw new ApiError(404, { message: "Account not found.", code: "not_found" });
    u.emailVerifiedAt = new Date().toISOString();
    delete d.otps[key];
    return issueSession(u); // profile is created on verification
  },

  async resendOtp(email: string): Promise<SignupResponse> {
    await latency(500);
    const d = db();
    const key = email.trim().toLowerCase();
    const otp = d.otps[key];
    if (!otp) throw new ApiError(410, { message: "No pending verification for this email.", code: "otp_missing" });
    const wait = Math.ceil((otp.resendAt - Date.now()) / 1000);
    if (wait > 0) throw new ApiError(429, { message: `Please wait ${wait}s before requesting another code.`, code: "otp_throttled" });
    const code = String(Math.floor(100000 + Math.random() * 900000));
    d.otps[key] = { code, expiresAt: Date.now() + 10 * 60000, attempts: 0, resendAt: Date.now() + 30000 };
    saveDb();
    return { email: key, resendAvailableIn: 30, demoOtp: code };
  },

  async signin(p: SigninPayload): Promise<AuthSession> {
    await latency(600);
    const u = db().users.find((x) => x.email === p.email.trim().toLowerCase());
    if (!u || u.password !== p.password) throw new ApiError(401, { message: "Incorrect email or password.", code: "invalid_credentials" });
    if (!u.emailVerifiedAt) throw new ApiError(403, { message: "Please verify your email to continue.", code: "email_unverified" });
    return issueSession(u);
  },

  async me(): Promise<AuthSession> {
    await latency(150);
    const u = requireUser();
    return { token: tokenStore.get() ?? "", user: publicUser(u), profile: u.profile };
  },

  async signout(): Promise<void> {
    const t = tokenStore.get();
    if (t) {
      delete db().tokens[t];
      saveDb();
    }
  },

  async updateProfile(patch: Partial<Pick<User, "name" | "mobile">> & Partial<DemoUser["profile"]>): Promise<AuthSession> {
    await latency(500);
    const u = requireUser();
    if (patch.name !== undefined) u.name = patch.name;
    if (patch.mobile !== undefined) u.mobile = patch.mobile;
    u.profile = { ...u.profile, ...patch, userId: u.id };
    saveDb();
    return { token: tokenStore.get() ?? "", user: publicUser(u), profile: u.profile };
  },
};

/* ============================================================= CATALOG */

function subjectView(id: string): Subject {
  const s = findSubject(id)!;
  return { id: s.id, name: s.name, icon: s.icon, topicCount: s.topics.length };
}

export const demoCatalog = {
  async classes(): Promise<SchoolClass[]> {
    await latency(200);
    return CLASSES;
  },
  async boards(): Promise<Board[]> {
    await latency(150);
    return BOARDS;
  },
  async exams(): Promise<EntranceExam[]> {
    await latency(200);
    return EXAMS;
  },
  async subjects(category: TestCategory, scopeId: string): Promise<Subject[]> {
    await latency(250);
    const level = Number(scopeId.replace("class-", ""));
    const ids = category === "class" ? subjectIdsForClass(level) : subjectIdsForExam(scopeId);
    return ids.map(subjectView);
  },
  async topics(subjectId: string): Promise<Topic[]> {
    await latency(250);
    return (findSubject(subjectId)?.topics ?? []).map((t) => ({ id: t.id, name: t.name, subjectId, subtopicCount: t.subtopics.length }));
  },
  async subtopics(subjectId: string, topicId: string): Promise<Subtopic[]> {
    await latency(250);
    return (findTopic(subjectId, topicId)?.subtopics ?? []).map((s) => ({ id: s.id, name: s.name, topicId, questionCount: generatePool(s.id, 40, 1).length }));
  },
};

/* ================================================================ TESTS */

function toClient(a: ServerAttempt): TestAttempt {
  return {
    id: a.id,
    title: a.title,
    selection: a.selection,
    labels: a.labels,
    status: a.status,
    totalQuestions: a.questions.length,
    durationMinutes: a.durationMinutes,
    startedAt: a.startedAt,
    expiresAt: a.expiresAt,
    serverNow: new Date().toISOString(),
    // Answer key and explanations are stripped – never sent before submission.
    questions: a.questions.map((q) => ({
      id: q.id,
      number: q.number,
      text: q.text,
      options: q.options,
      marks: q.marks,
      topic: q.topicName,
      subtopic: q.subtopicName,
      difficulty: q.difficulty,
    })),
    answers: a.answers,
  };
}

/** Server-side timer enforcement: an expired attempt is auto-submitted on any access. */
function enforceExpiry(a: ServerAttempt): void {
  if (a.status !== "in_progress") return;
  if (Date.now() > new Date(a.expiresAt).getTime() + GRACE_MS) finalize(a, true);
}

function finalize(a: ServerAttempt, auto: boolean): void {
  const d = db();
  const now = Date.now();
  a.submittedAt = new Date(Math.min(now, new Date(a.expiresAt).getTime())).toISOString();
  a.status = auto ? "auto_submitted" : "submitted";
  a.result = gradeAttempt(d, a, auto);
  saveDb();
}

function ownAttempt(id: string): ServerAttempt {
  const u = requireUser();
  const a = db().attempts[id];
  if (!a || a.userId !== u.id) throw new ApiError(404, { message: "Test attempt not found.", code: "not_found" });
  enforceExpiry(a);
  return a;
}

function validateSelection(sel: TestSelection): void {
  const errors: Record<string, string[]> = {};
  if (sel.category === "class") {
    if (!sel.classId) errors.classId = ["Select a class."];
    if (!sel.boardId) errors.boardId = ["Select a board."];
  } else if (!sel.examId) errors.examId = ["Select an entrance exam."];
  if (!sel.subjectId) errors.subjectId = ["Select a subject."];
  if (!sel.topicId) errors.topicId = ["Select a topic."];
  if (!sel.subtopicId) errors.subtopicId = ["Select a subtopic."];
  if (Object.keys(errors).length) throw new ApiError(422, { message: "Validation failed", errors });
}

export const demoTests = {
  async config(): Promise<TestSummaryConfig> {
    await latency(100);
    return { ...TEST_DEFAULTS };
  },

  async start(sel: TestSelection): Promise<TestAttempt> {
    await latency(900);
    validateSelection(sel);
    const u = requireUser();
    const d = db();
    // One active attempt per student: resume it instead of creating a second.
    const active = Object.values(d.attempts).find((a) => a.userId === u.id && a.status === "in_progress");
    if (active) {
      enforceExpiry(active);
      if (active.status === "in_progress") {
        throw new ApiError(409, { message: "You already have a test in progress.", code: "attempt_in_progress", errors: { attemptId: [active.id] } });
      }
    }
    const seed = Math.floor(Math.random() * 1e9);
    const questions = generatePaper(d, sel, u.id, seed);
    if (questions.length < TEST_DEFAULTS.totalQuestions) {
      throw new ApiError(422, { message: "Not enough questions are available for this selection yet.", code: "insufficient_questions" });
    }
    const now = new Date();
    const a: ServerAttempt = {
      id: uid("att"),
      userId: u.id,
      title: titleFor(sel),
      selection: sel,
      labels: labelsFor(sel),
      subjectName: findSubject(sel.subjectId)?.name ?? "",
      questions,
      answers: questions.map((q, i) => ({ questionId: q.id, selected: null, markedForReview: false, visited: i === 0, timeSpent: 0 })),
      startedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + TEST_DEFAULTS.durationMinutes * 60000).toISOString(),
      durationMinutes: TEST_DEFAULTS.durationMinutes,
      status: "in_progress",
      submittedAt: null,
      result: null,
    };
    d.attempts[a.id] = a;
    saveDb();
    return toClient(a);
  },

  async get(id: string): Promise<TestAttempt> {
    await latency(400);
    return toClient(ownAttempt(id));
  },

  async active(): Promise<TestAttempt | null> {
    await latency(150);
    const u = requireUser();
    const a = Object.values(db().attempts).find((x) => x.userId === u.id && x.status === "in_progress");
    if (!a) return null;
    enforceExpiry(a);
    return a.status === "in_progress" ? toClient(a) : null;
  },

  async saveAnswer(id: string, p: SaveAnswerPayload): Promise<SaveAnswerResponse> {
    await latency(120);
    const a = ownAttempt(id);
    if (a.status !== "in_progress") return { savedAt: a.submittedAt ?? new Date().toISOString(), serverNow: new Date().toISOString(), status: a.status };
    const ans = a.answers.find((x) => x.questionId === p.questionId);
    if (!ans) throw new ApiError(422, { message: "Question does not belong to this attempt.", code: "invalid_question" });
    ans.selected = p.selected;
    ans.markedForReview = p.markedForReview;
    ans.visited = true;
    ans.timeSpent = Math.max(ans.timeSpent, p.timeSpent);
    saveDb();
    return { savedAt: new Date().toISOString(), serverNow: new Date().toISOString(), status: a.status };
  },

  async submit(id: string): Promise<TestResult> {
    await latency(1100);
    const a = ownAttempt(id);
    if (a.status === "in_progress") finalize(a, Date.now() >= new Date(a.expiresAt).getTime());
    return a.result as TestResult;
  },

  async list(): Promise<AttemptListItem[]> {
    await latency(350);
    const u = requireUser();
    return Object.values(db().attempts)
      .filter((a) => a.userId === u.id)
      .map((a) => {
        enforceExpiry(a);
        return a;
      })
      .sort((x, y) => y.startedAt.localeCompare(x.startedAt))
      .map((a) => ({
        id: a.id,
        title: a.title,
        subject: a.subjectName,
        category: a.selection.category,
        status: a.status,
        score: a.result?.score ?? 0,
        maxScore: a.questions.length * TEST_DEFAULTS.marksPerQuestion,
        accuracy: a.result?.accuracy ?? 0,
        submittedAt: a.submittedAt,
        startedAt: a.startedAt,
        durationSeconds: a.result?.timeTakenSeconds ?? 0,
      }));
  },
};

/* ============================================================== RESULTS */

export const demoResults = {
  async get(id: string): Promise<TestResult> {
    await latency(500);
    const a = ownAttempt(id);
    if (!a.result) throw new ApiError(409, { message: "This test has not been submitted yet.", code: "attempt_in_progress" });
    return a.result;
  },
  async review(id: string): Promise<ReviewedQuestion[]> {
    await latency(500);
    const a = ownAttempt(id);
    if (!a.result) throw new ApiError(403, { message: "Answers are available only after submission.", code: "attempt_in_progress" });
    return a.questions.map((q, i) => ({
      id: q.id,
      number: q.number,
      text: q.text,
      options: q.options,
      selected: a.answers[i]?.selected ?? null,
      correctOption: q.correctKey,
      explanation: q.explanation,
      topic: q.topicName,
      subtopic: q.subtopicName,
      difficulty: q.difficulty,
      marks: q.marks,
      timeSpent: a.answers[i]?.timeSpent ?? 0,
    }));
  },
};

/* ======================================================= SKILL / DASHBOARD */

function completed(userId: string): ServerAttempt[] {
  return Object.values(db().attempts)
    .filter((a) => a.userId === userId && a.result)
    .sort((x, y) => (x.submittedAt ?? "").localeCompare(y.submittedAt ?? ""));
}

function topicMasteryFor(attempts: ServerAttempt[]): TopicMastery[] {
  const m = new Map<string, { subject: string; wc: number; wa: number; n: number }>();
  for (const a of attempts) {
    a.questions.forEach((q, i) => {
      const sel = a.answers[i]?.selected;
      if (!sel) return;
      const k = q.subtopicName;
      const row = m.get(k) ?? { subject: a.subjectName, wc: 0, wa: 0, n: 0 };
      const w = DIFFICULTY_WEIGHT[q.difficulty];
      row.wa += w;
      row.n++;
      if (sel === q.correctKey) row.wc += w;
      m.set(k, row);
    });
  }
  // Bayesian smoothing toward 50% with a prior worth 5 weighted answers.
  const K = 5;
  return [...m.entries()]
    .map(([topic, r]) => {
      const mastery = Math.round(((r.wc + 0.5 * K) / (r.wa + K)) * 100);
      return { subject: r.subject, topic, mastery, level: masteryLevel(mastery), questionsAttempted: r.n };
    })
    .sort((a, b) => b.questionsAttempted - a.questionsAttempted);
}

function subjectSkillsFor(attempts: ServerAttempt[]): SubjectSkill[] {
  const bySubject = new Map<string, ServerAttempt[]>();
  attempts.forEach((a) => bySubject.set(a.subjectName, [...(bySubject.get(a.subjectName) ?? []), a]));
  const monthAgo = Date.now() - 30 * 86400000;
  return [...bySubject.entries()].map(([subject, list]) => {
    const accs: number[] = [];
    const skills = list.map((a) => {
      const s = skillForAttempt(a, accs).testSkill;
      accs.push(a.result?.accuracy ?? 0);
      return { s, at: new Date(a.submittedAt ?? 0).getTime() };
    });
    const recent = skills.slice(-3);
    const score = Math.round(recent.reduce((t, x) => t + x.s, 0) / recent.length);
    const older = skills.filter((x) => x.at < monthAgo);
    const trend = older.length ? score - Math.round(older.reduce((t, x) => t + x.s, 0) / older.length) : 0;
    return { subject, score, accuracy: Math.round(accs.reduce((t, x) => t + x, 0) / accs.length), testsTaken: list.length, trend };
  });
}

function streak(attempts: ServerAttempt[]): number {
  const days = new Set(attempts.map((a) => (a.submittedAt ?? "").slice(0, 10)));
  let n = 0;
  const d = new Date();
  if (!days.has(d.toISOString().slice(0, 10))) d.setDate(d.getDate() - 1);
  while (days.has(d.toISOString().slice(0, 10))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

function selectionForSubtopic(base: TestSelection, subjectId: string, subtopicId: string): TestSelection | null {
  const topic = findSubject(subjectId)?.topics.find((t) => t.subtopics.some((s) => s.id === subtopicId));
  return topic ? { ...base, subjectId, topicId: topic.id, subtopicId } : null;
}

function recommendations(attempts: ServerAttempt[], mastery: TopicMastery[]): RecommendedTest[] {
  const last = attempts[attempts.length - 1];
  if (!last) return [];
  const base: TestSelection = { category: last.selection.category, classId: last.selection.classId, boardId: last.selection.boardId, examId: last.selection.examId };
  const recs: RecommendedTest[] = [];
  const idOf = (name: string) => {
    for (const s of SUBJECTS) for (const t of s.topics) for (const st of t.subtopics) if (st.name === name && s.id !== "science") return { subjectId: s.id, subtopicId: st.id };
    return null;
  };
  const weakest = [...mastery].sort((a, b) => a.mastery - b.mastery)[0];
  const strongest = [...mastery].sort((a, b) => b.mastery - a.mastery)[0];
  if (weakest) {
    const ids = idOf(weakest.topic);
    const sel = ids && selectionForSubtopic(base, ids.subjectId, ids.subtopicId);
    if (sel) recs.push({ id: "rec-weak", title: weakest.topic, subject: weakest.subject, reason: `Mastery ${weakest.mastery}% – strengthen the fundamentals here first.`, difficultyHint: "Build foundations", selection: sel });
  }
  const practised = new Set(mastery.map((m) => m.topic));
  const subj = findSubject(last.selection.subjectId);
  const fresh = subj?.topics.flatMap((t) => t.subtopics).find((s) => !practised.has(s.name));
  if (subj && fresh) {
    const sel = selectionForSubtopic(base, subj.id, fresh.id);
    if (sel) recs.push({ id: "rec-new", title: fresh.name, subject: subj.name, reason: "You haven't practised this subtopic yet.", difficultyHint: "Level up", selection: sel });
  }
  if (strongest && strongest.topic !== weakest?.topic) {
    const ids = idOf(strongest.topic);
    const sel = ids && selectionForSubtopic(base, ids.subjectId, ids.subtopicId);
    if (sel) recs.push({ id: "rec-strong", title: strongest.topic, subject: strongest.subject, reason: `You're at ${strongest.mastery}% – expect a harder mix next time.`, difficultyHint: "Challenge", selection: sel });
  }
  return recs;
}

export const demoInsights = {
  async dashboard(): Promise<DashboardSummary> {
    await latency(600);
    const u = requireUser();
    const done = completed(u.id);
    const mastery = topicMasteryFor(done);
    const history = done.map((a) => ({ date: a.submittedAt ?? "", score: a.result?.skillScore ?? 0 }));
    const practisedSubjects = new Set(done.map((a) => a.selection.subjectId));
    const totalSub = [...practisedSubjects].reduce((n, id) => n + (findSubject(id)?.topics.reduce((m, t) => m + t.subtopics.length, 0) ?? 0), 0);
    const weekAgo = Date.now() - 7 * 86400000;
    const recent = await demoTests.list();
    const prev = history.length > 1 ? history[history.length - 2]?.score ?? 0 : 0;
    return {
      isFirstTime: done.length === 0,
      skillScore: u.skillScore ?? 0,
      skillScoreDelta: history.length > 1 ? (u.skillScore ?? 0) - prev : 0,
      testsCompleted: done.length,
      averageAccuracy: done.length ? Math.round(done.reduce((s, a) => s + (a.result?.accuracy ?? 0), 0) / done.length) : 0,
      weeklyGoal: { completed: done.filter((a) => new Date(a.submittedAt ?? 0).getTime() > weekAgo).length, target: 3 },
      learningProgress: totalSub ? Math.round((mastery.length / totalSub) * 100) : 0,
      streakDays: streak(done),
      recentResults: recent.filter((r) => r.status !== "in_progress").slice(0, 5),
      subjectPerformance: subjectSkillsFor(done),
      topicMastery: mastery.slice(0, 8),
      skillHistory: history,
      recommended: recommendations(done, mastery),
    };
  },

  async skill(): Promise<SkillScoreOverview> {
    await latency(600);
    const u = requireUser();
    const done = completed(u.id);
    const accs: number[] = [];
    const comps = done.map((a) => {
      const c = skillForAttempt(a, accs);
      accs.push(a.result?.accuracy ?? 0);
      return c;
    });
    const avg = (f: (c: (typeof comps)[number]) => number) => (comps.length ? comps.slice(-5).reduce((s, c) => s + f(c), 0) / Math.min(5, comps.length) : 0);
    const overall = u.skillScore ?? 0;
    return {
      overall,
      level: masteryLevel(overall / 10),
      accuracy: Math.round(avg((c) => c.accuracy) * 100),
      consistency: Math.round(avg((c) => c.consistency) * 100),
      speed: Math.round(avg((c) => c.speed) * 100),
      weights: SKILL_WEIGHTS,
      subjects: subjectSkillsFor(done),
      topics: topicMasteryFor(done),
      history: done.map((a) => ({ date: a.submittedAt ?? "", score: a.result?.skillScore ?? 0 })),
    };
  },
};

/* ================================================================ ADMIN */

const SAMPLE_NAMES = ["Ishita Verma", "Rohan Gupta", "Ananya Iyer", "Kabir Singh", "Meera Pillai", "Arjun Reddy", "Sara Khan", "Vihaan Joshi", "Diya Menon", "Aditya Rao", "Neha Kulkarni", "Yash Agarwal", "Tara Bose", "Kunal Desai", "Riya Chatterjee", "Dev Malhotra"];

let adminQuestionCache: AdminQuestion[] | null = null;

function adminQuestions(): AdminQuestion[] {
  if (adminQuestionCache) return adminQuestionCache;
  const out: AdminQuestion[] = [];
  let n = 0;
  for (const s of SUBJECTS) {
    if (s.id === "science") continue;
    for (const t of s.topics)
      for (const st of t.subtopics)
        for (const q of generatePool(st.id, 6, 7)) {
          n++;
          const isClass = n % 3 === 0;
          const exam = s.id === "biology" ? "neet" : "jee-main";
          out.push({
            id: q.id,
            category: isClass ? "class" : "entrance",
            scope: isClass ? "Class 12" : exam === "neet" ? "NEET" : "JEE Main",
            classId: isClass ? "class-12" : null,
            examId: isClass ? null : exam,
            subjectId: s.id,
            topicId: t.id,
            subtopicId: `${t.id}:${st.id}`,
            subject: s.name,
            topic: t.name,
            subtopic: st.name,
            difficulty: q.difficulty,
            text: q.text,
            options: { A: q.options[0], B: q.options[1], C: q.options[2], D: q.options[3] },
            correctOption: "A",
            explanation: q.explanation,
            marks: q.marks,
            status: n % 17 === 0 ? "draft" : "active",
            stats: { attempts: 40 + ((n * 37) % 900), correctRate: 0.25 + ((n * 13) % 60) / 100 },
            updatedAt: new Date(Date.now() - ((n * 5) % 60) * 86400000).toISOString(),
          });
        }
  }
  adminQuestionCache = out;
  return out;
}

function upsertAdminQuestion(input: AdminQuestionInput, id?: string): AdminQuestion {
  const list = adminQuestions();
  const now = new Date().toISOString();
  if (id) {
    const i = list.findIndex((q) => q.id === id);
    if (i < 0) throw new ApiError(404, { message: "Question not found." });
    list[i] = { ...(list[i] as AdminQuestion), ...input, updatedAt: now };
    return list[i] as AdminQuestion;
  }
  const q: AdminQuestion = { ...input, id: uid("q"), stats: { attempts: 0, correctRate: 0 }, updatedAt: now };
  list.unshift(q);
  return q;
}

export const demoAdmin = {
  async analytics(): Promise<PlatformAnalytics> {
    await latency(600);
    requireAdmin();
    const qs = adminQuestions();
    const days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date(Date.now() - (29 - i) * 86400000);
      const base = 120 + Math.round(60 * Math.sin(i / 3)) + i * 4;
      return { date: d.toISOString(), attempts: d.getDay() === 0 ? Math.round(base * 1.4) : base };
    });
    return {
      totals: { students: 4821, questions: qs.length, attempts: days.reduce((s, d) => s + d.attempts, 0), avgAccuracy: 63 },
      attemptsByDay: days,
      subjectAccuracy: [
        { subject: "Physics", accuracy: 58 },
        { subject: "Chemistry", accuracy: 64 },
        { subject: "Mathematics", accuracy: 55 },
        { subject: "Biology", accuracy: 71 },
      ],
      difficultyMix: {
        easy: qs.filter((q) => q.difficulty === "easy").length,
        medium: qs.filter((q) => q.difficulty === "medium").length,
        hard: qs.filter((q) => q.difficulty === "hard").length,
      },
    };
  },

  async students(): Promise<AdminStudent[]> {
    await latency(500);
    requireAdmin();
    const real = db().users.filter((u) => u.role === "student").map<AdminStudent>((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      mobile: u.mobile,
      verified: !!u.emailVerifiedAt,
      testsTaken: u.profile.testsCompleted,
      skillScore: u.skillScore ?? 0,
      lastActiveAt: completed(u.id).at(-1)?.submittedAt ?? u.createdAt,
      status: "active",
    }));
    const sample = SAMPLE_NAMES.map<AdminStudent>((name, i) => ({
      id: `sample_${i}`,
      name,
      email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
      mobile: `98${String(10000000 + i * 7919).slice(0, 8)}`,
      verified: i % 7 !== 3,
      testsTaken: (i * 7) % 31,
      skillScore: 300 + ((i * 131) % 600),
      lastActiveAt: new Date(Date.now() - ((i * 11) % 20) * 86400000).toISOString(),
      status: i % 9 === 4 ? "suspended" : "active",
    }));
    return [...real, ...sample];
  },

  async results(): Promise<AdminResultRow[]> {
    await latency(500);
    requireAdmin();
    const d = db();
    return Object.values(d.attempts)
      .filter((a) => a.result)
      .sort((x, y) => (y.submittedAt ?? "").localeCompare(x.submittedAt ?? ""))
      .map((a) => ({
        attemptId: a.id,
        student: d.users.find((u) => u.id === a.userId)?.name ?? "Unknown",
        title: a.title,
        score: a.result?.score ?? 0,
        maxScore: a.result?.maxScore ?? 0,
        accuracy: a.result?.accuracy ?? 0,
        status: a.status === "auto_submitted" ? "auto_submitted" : "submitted",
        submittedAt: a.submittedAt ?? a.startedAt,
      }));
  },

  async questions(): Promise<AdminQuestion[]> {
    await latency(500);
    requireAdmin();
    return [...adminQuestions()];
  },

  async saveQuestion(p: QuestionPayload, id?: string): Promise<AdminQuestion> {
    await latency(500);
    requireAdmin();
    // Resolve display names from the (editable) demo admin catalog, like the API does from ids.
    const cat = demoAdminCatalog();
    const subject = cat.subjects.find((s) => s.id === p.subjectId);
    const topic = subject?.topics.find((t) => t.id === p.topicId);
    const subtopic = topic?.subtopics.find((st) => st.id === p.subtopicId);
    const scope = p.category === "class" ? cat.classes.find((c) => c.id === p.classId)?.name : cat.exams.find((e) => e.id === p.examId)?.shortName;
    if (!subject || !topic || !subtopic || !scope) throw new ApiError(422, { message: "Validation failed", code: "validation_failed", errors: { subtopicId: ["Subtopic, topic and subject do not match."] } });
    const input: AdminQuestionInput = { ...p, scope, subject: subject.name, topic: topic.name, subtopic: subtopic.name };
    return upsertAdminQuestion(input, id);
  },

  async deleteQuestion(id: string): Promise<void> {
    await latency(400);
    requireAdmin();
    const list = adminQuestions();
    const i = list.findIndex((q) => q.id === id);
    if (i >= 0) list.splice(i, 1);
  },

  async importQuestions(rows: BulkImportRow[]): Promise<{ imported: number; failed: number }> {
    await latency(900);
    requireAdmin();
    const valid = rows.filter((r) => r.errors.length === 0);
    for (const r of valid) upsertAdminQuestion(r.data as AdminQuestionInput);
    return { imported: valid.length, failed: rows.length - valid.length };
  },

  /* ---------------------------------------------------------- catalog management */
  async catalog(): Promise<AdminCatalog> {
    await latency(400);
    requireAdmin();
    return demoAdminCatalogSnapshot();
  },

  async saveCatalogItem<T extends CatalogType>(type: T, payload: CatalogPayloads[T], id?: string): Promise<AdminCatalog> {
    await latency(450);
    requireAdmin();
    return demoSaveCatalogItem(type, payload, id);
  },

  async deleteCatalogItem(type: CatalogType, id: string): Promise<AdminCatalog> {
    await latency(400);
    requireAdmin();
    return demoDeleteCatalogItem(type, id);
  },

  /* ---------------------------------------------------------------- test rules */
  async testRules(): Promise<AdminTestRules> {
    await latency(200);
    requireAdmin();
    // Demo mode keeps one global rule set; per-course overrides need the real backend.
    return { mockQuestions: 90, mockMinutes: 120, screenLock: true, maxWarnings: 3, ...demoRules, courses: [] };
  },

  async updateTestRules(r: TestSummaryConfig): Promise<AdminTestRules> {
    await latency(450);
    requireAdmin();
    if (r.negativeMarks > r.marksPerQuestion) throw new ApiError(422, { message: "Validation failed", code: "validation_failed", errors: { negativeMarks: ["Negative marks can’t be more than the marks for a correct answer."] } });
    setDemoRules(r);
    return this.testRules();
  },

  async catalogTree(): Promise<CatalogNode[]> {
    await latency(400);
    requireAdmin();
    const subjectNodes = (ids: string[], prefix: string): CatalogNode[] =>
      ids.map((sid) => {
        const s = findSubject(sid)!;
        return {
          id: `${prefix}-${s.id}`,
          name: s.name,
          type: "subject",
          children: s.topics.map((t) => ({
            id: `${prefix}-${t.id}`,
            name: t.name,
            type: "topic",
            children: t.subtopics.map((st) => ({ id: `${prefix}-${st.id}`, name: st.name, type: "subtopic", questionCount: generatePool(st.id, 40, 1).length })),
          })),
        };
      });
    return [
      ...CLASSES.map<CatalogNode>((c) => ({ id: c.id, name: c.name, type: "class", children: subjectNodes(subjectIdsForClass(c.level), c.id) })),
      ...EXAMS.map<CatalogNode>((e) => ({ id: e.id, name: e.name, type: "exam", children: subjectNodes(subjectIdsForExam(e.id), e.id) })),
    ];
  },

  async adaptiveStats(): Promise<DifficultyScopeStats[]> {
    await latency(500);
    requireAdmin();
    const d = db();
    return Object.entries(d.scopeStats)
      .map(([key, s]) => {
        const [head, subj, topic, sub] = key.split("|");
        const { rec, mix, rate } = scopeRecommendation(d, key);
        const scope = head?.startsWith("class:") ? CLASSES.find((c) => c.id === head.slice(6))?.name : EXAMS.find((e) => e.id === head?.slice(5))?.shortName;
        return {
          scopeKey: key,
          scopeLabel: `${scope} · ${findSubject(subj)?.name} · ${findTopic(subj, topic)?.name} · ${sub ? subtopicName(sub) : ""}`,
          sampleSize: s.answered,
          uniqueStudents: s.students.length,
          correctRate: rate,
          distribution: mix,
          recommendation: rec,
          lastRecalculatedAt: new Date(Date.now() - 3600000).toISOString(),
        };
      })
      .sort((a, b) => b.sampleSize - a.sampleSize);
  },

  async adaptiveConfig(): Promise<AdaptiveEngineConfig> {
    await latency(200);
    requireAdmin();
    return { ...ADAPTIVE_CONFIG };
  },

  async updateAdaptiveConfig(cfg: AdaptiveEngineConfig): Promise<AdaptiveEngineConfig> {
    await latency(500);
    requireAdmin();
    Object.assign(ADAPTIVE_CONFIG, cfg);
    return { ...ADAPTIVE_CONFIG };
  },

  async skillWeights() {
    await latency(200);
    requireAdmin();
    return { ...SKILL_WEIGHTS };
  },

  async updateSkillWeights(w: typeof SKILL_WEIGHTS) {
    await latency(500);
    requireAdmin();
    const sum = w.accuracy + w.difficulty + w.consistency + w.speed;
    if (Math.abs(sum - 1) > 0.001) throw new ApiError(422, { message: "Weights must add up to 100%.", errors: { weights: ["Weights must add up to 100%."] } });
    Object.assign(SKILL_WEIGHTS, w);
    return { ...SKILL_WEIGHTS };
  },

  scopeKeyFor: scopeKey,
};
