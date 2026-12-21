/**
 * Where one test's result opens in the admin panel: Test Management → Test results →
 * /dashboard/test-results/{attempt}. `studentId` (the student's id token) lets it load at once.
 */
export const testResultHref = (attemptId: string, studentId?: string | null): string =>
  `/dashboard/test-results/${attemptId}${studentId ? `?student=${encodeURIComponent(studentId)}` : ""}`;