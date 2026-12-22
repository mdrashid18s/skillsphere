/** Names for a URL's section where the URL word alone doesn't read well ("tests-taken" → "tests taken"). */
const NAMES: Record<string, string> = {
  "": "page",
  adaptive: "adaptive engine",
  badges: "points & badges",
  content: "content health",
  emails: "email templates",
  pyq: "papers",
  "review-log": "reviewer log",
  "review-dashboard": "review desk",
  "test-logs": "test logs",
  "tests-taken": "tests taken",
  "test-results": "test results",
  subscription: "your plans",
  subscriptions: "subscribers",
  "thank-you": "your order",
};

/**
 * The section a URL belongs to, in words, for "Loading <section>…":
 * /dashboard → "dashboard", /dashboard/tests-taken/… → "tests taken", /leaderboard → "leaderboard".
 */
export function sectionName(pathname: string | null | undefined): string {
  const segs = (pathname ?? "").split("/").filter(Boolean);
  const inPanel = segs[0] === "dashboard" || segs[0] === "super-admin";
  const key = inPanel ? (segs[1] ?? "dashboard") : (segs[0] ?? "");
  return NAMES[key] ?? key.replace(/-/g, " ");
}
