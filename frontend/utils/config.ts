export const APP_NAME = "SkillSphere";

export const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1").replace(/\/$/, "");

/**
 * Demo mode runs the in-browser adapter in services/demo with sample data.
 * Nothing is sent to or saved on a server in this mode.
 * Defaults to true until the Laravel API is deployed.
 */
export const DEMO_MODE = (process.env.NEXT_PUBLIC_DEMO_MODE ?? "true") !== "false";

export const TEST_DEFAULTS = {
  totalQuestions: 50,
  durationMinutes: 60,
  marksPerQuestion: 4,
  negativeMarks: 1,
} as const;
