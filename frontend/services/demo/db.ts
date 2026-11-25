/**
 * In-browser store for DEMO MODE ONLY. It plays the role of the Laravel API + database so the
 * UI can be exercised without a backend. Data lives in this browser's localStorage and is never
 * sent anywhere. Passwords are stored in plain text here because it is a local demo – the real
 * backend hashes with bcrypt/argon2 (see backend/app/Services/Authentication).
 */
import type { Profile, User } from "@/types/auth";
import type { AnswerState, OptionKey } from "@/types/test";
import type { SelectionLabels, TestSelection } from "@/types/catalog";
import type { TestResult } from "@/types/result";
import type { QuestionRecord } from "./questions.data";
import { readJSON, writeJSON } from "@/utils/storage";

export interface DemoUser extends User {
  password: string;
  profile: Profile;
  skillScore: number | null;
}

export interface ServerQuestion extends Omit<QuestionRecord, "options"> {
  number: number;
  options: { key: OptionKey; text: string }[];
  correctKey: OptionKey;
  topicName: string;
  subtopicName: string;
}

export interface ServerAttempt {
  id: string;
  userId: string;
  title: string;
  selection: TestSelection;
  labels: SelectionLabels;
  subjectName: string;
  questions: ServerQuestion[];
  answers: AnswerState[];
  startedAt: string;
  expiresAt: string;
  durationMinutes: number;
  status: "in_progress" | "submitted" | "auto_submitted";
  submittedAt: string | null;
  result: TestResult | null;
}

export interface ScopeStat {
  answered: number;
  correct: number;
  students: string[];
}

export interface DemoDB {
  version: number;
  users: DemoUser[];
  otps: Record<string, { code: string; expiresAt: number; attempts: number; resendAt: number }>;
  tokens: Record<string, string>; // token -> userId
  attempts: Record<string, ServerAttempt>;
  scopeStats: Record<string, ScopeStat>;
}

const KEY = "ss_demo_db";
const VERSION = 3;

let cache: DemoDB | null = null;

export function emptyDb(): DemoDB {
  return { version: VERSION, users: [], otps: {}, tokens: {}, attempts: {}, scopeStats: {} };
}

export function loadDb(init: (db: DemoDB) => void): DemoDB {
  if (cache) return cache;
  const stored = readJSON<DemoDB | null>(KEY, null);
  if (stored && stored.version === VERSION) {
    cache = stored;
  } else {
    cache = emptyDb();
    init(cache);
    saveDb();
  }
  return cache;
}

export function saveDb(): void {
  if (cache) writeJSON(KEY, cache);
}

export function resetDb(): void {
  cache = null;
  writeJSON(KEY, null);
}

export function uid(prefix: string): string {
  const rand = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

/** Simulated network latency so loading states are visible. */
export function latency(ms = 350): Promise<void> {
  return new Promise((r) => setTimeout(r, ms + Math.random() * 200));
}
