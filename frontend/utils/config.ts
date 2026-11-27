export const APP_NAME = "SkillSphere";

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8010/api/v1").replace(/\/$/, "");

/**
 * Demo mode runs the in-browser adapter in services/demo with sample data.
 * Nothing is sent to or saved on a server in this mode.
 * Defaults to false so the real Laravel API is used.
 */
export const DEMO_MODE = (process.env.NEXT_PUBLIC_DEMO_MODE ?? "false") === "true";

export const TEST_DEFAULTS = {
  totalQuestions: 50,
  durationMinutes: 60,
  marksPerQuestion: 4,
  negativeMarks: 1,
} as const;
