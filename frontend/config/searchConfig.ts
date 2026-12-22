import {
  Activity,
  Award,
  BarChart3,
  Megaphone,
  ClipboardCheck,
  ClipboardList,
  Compass,
  CreditCard,
  Crown,
  FileClock,
  FileQuestion,
  Flame,
  FolderTree,
  GraduationCap,
  HeartPulse,
  IndianRupee,
  Inbox,
  KeyRound,
  Layers,
  LayoutDashboard,
  PlayCircle,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  TicketPercent,
  Trophy,
  UserCog,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { User } from "@/types/auth";
import { can, type Permission } from "@/utils/rbac";

export interface SearchPageEntry {
  title: string;
  subtitle: string;
  url: string;
  keywords: string;
  icon: LucideIcon;
  scope: "student" | "staff";
  perm?: Permission;
  /** Shown only to super_admin (not assignable custom roles). */
  superAdminOnly?: boolean;
  /** Hidden if the user holds this permission (e.g., avoid duplicate dashboard entries). */
  unless?: Permission;
  badge?: string;
  /** Surface as a quick shortcut when the search box focuses with an empty query. */
  quick?: boolean;
}

/** Centralized, permission-driven registry of portal navigation destinations. */
export const SEARCH_PAGE_ENTRIES: SearchPageEntry[] = [
  // Student portal
  { title: "Dashboard", subtitle: "Overall score, streak & courses", url: "/dashboard", keywords: "dashboard home overview score", icon: LayoutDashboard, scope: "student", badge: "Page", quick: true },
  { title: "Start a Test", subtitle: "Published, topic & practice tests", url: "/test/start", keywords: "start test mock practice topic free paid", icon: PlayCircle, scope: "student", badge: "Page", quick: true },
  { title: "My Tests", subtitle: "Attempts and scores history", url: "/dashboard/tests", keywords: "my tests attempts history scores", icon: ClipboardList, scope: "student", badge: "Page" },
  { title: "Performance", subtitle: "Subject analytics & detailed reports", url: "/dashboard/performance", keywords: "performance analytics report accuracy mistakes", icon: BarChart3, scope: "student", badge: "Page", quick: true },
  { title: "Topic Mastery", subtitle: "Mastery level per topic", url: "/dashboard/topic-mastery", keywords: "topics mastery weak strong subjects", icon: Target, scope: "student", badge: "Page" },
  { title: "PYQ Archive", subtitle: "Previous year papers & PDFs", url: "/pyq", keywords: "pyq previous year papers pdf", icon: FileClock, scope: "student", badge: "Page" },
  { title: "Announcements", subtitle: "News from SkillSphere", url: "/announcements", keywords: "announcements news notice updates alerts", icon: Megaphone, scope: "student", badge: "Page", quick: true },
  { title: "Leaderboard", subtitle: "Badge league & same-test rankings", url: "/leaderboard", keywords: "rank leaderboard position", icon: Trophy, scope: "student", badge: "Page" },
  { title: "My Badges", subtitle: "Points progress & unlocked tiers", url: "/badges", keywords: "badges points rewards", icon: Award, scope: "student", badge: "Page" },
  { title: "Practice Streak", subtitle: "Daily streak progress & rules", url: "/streak", keywords: "streak daily timer", icon: Flame, scope: "student", badge: "Page" },
  { title: "My Plans", subtitle: "Packages, plans & receipts", url: "/subscription", keywords: "plans subscription packages receipts buy", icon: CreditCard, scope: "student", badge: "Page" },
  { title: "Cart", subtitle: "Checkout & coupon codes", url: "/cart", keywords: "cart checkout payment coupon", icon: CreditCard, scope: "student", badge: "Page" },
  { title: "Messages", subtitle: "Support tickets & replies", url: "/messages", keywords: "messages support tickets help", icon: Inbox, scope: "student", badge: "Page" },
  { title: "My Profile", subtitle: "Details, student ID & courses", url: "/profile", keywords: "profile student id courses parent", icon: UserRound, scope: "student", badge: "Page" },
  { title: "Settings", subtitle: "Password & email alerts", url: "/dashboard/settings", keywords: "settings password notifications", icon: Settings, scope: "student", badge: "Page" },

  // Staff / Admin / Reviewer / Super Admin portals (scoped dynamically via RBAC)
  { title: "Admin Dashboard", subtitle: "Platform overview & analytics", url: "/dashboard", keywords: "admin dashboard overview analytics", icon: LayoutDashboard, scope: "staff", perm: "dashboard", badge: "Dashboard", quick: true },
  { title: "Review Desk", subtitle: "Questions waiting for review", url: "/dashboard", keywords: "review dashboard desk queue", icon: Sparkles, scope: "staff", perm: "review_dashboard", unless: "dashboard", badge: "Dashboard", quick: true },
  { title: "Review Questions", subtitle: "Publish or send back questions", url: "/dashboard/review", keywords: "review approve reject assigned pending questions", icon: ShieldCheck, scope: "staff", perm: "review", badge: "Review", quick: true },
  { title: "Reviewer Log", subtitle: "Published, sent-back & edit history", url: "/dashboard/review-log", keywords: "reviewer log history actions", icon: FileClock, scope: "staff", perm: "review_log", badge: "Log", quick: true },
  { title: "Students", subtitle: "Registered students, IDs & status", url: "/dashboard/students", keywords: "students users learners accounts id", icon: Users, scope: "staff", perm: "students", badge: "Students", quick: true },
  { title: "Test Results", subtitle: "Submitted results & student ranks", url: "/dashboard/results", keywords: "results marks ranks scores", icon: ClipboardCheck, scope: "staff", perm: "results", badge: "Results" },
  { title: "Tests", subtitle: "Create & publish free/paid tests", url: "/dashboard/tests", keywords: "tests assessments papers centralized", icon: ClipboardList, scope: "staff", perm: "tests", badge: "Tests", quick: true },
  { title: "Tests Taken", subtitle: "Students' completed & live attempts", url: "/dashboard/tests-taken", keywords: "tests taken attempts history scores", icon: ClipboardCheck, scope: "staff", perm: "test_logs", badge: "Tests" },
  { title: "Test Logs", subtitle: "Step-by-step logs & screen flags", url: "/dashboard/test-logs", keywords: "test logs attempts flagged warnings screen lock", icon: ShieldAlert, scope: "staff", perm: "test_logs", badge: "Log" },
  { title: "Revenue", subtitle: "Transactions, Razorpay & exports", url: "/dashboard/revenue", keywords: "revenue payments razorpay transactions", icon: IndianRupee, scope: "staff", perm: "revenue", badge: "Finance" },
  { title: "Subscribers", subtitle: "Student plans & subscriptions", url: "/dashboard/subscriptions", keywords: "subscribers plans packages", icon: Crown, scope: "staff", perm: "subscriptions", badge: "Plans" },
  { title: "Plans", subtitle: "Package pricing & test tiers", url: "/dashboard/plans", keywords: "plans pricing packages tiers", icon: Layers, scope: "staff", perm: "plans", badge: "Plans" },
  { title: "Coupons", subtitle: "Discount codes & offers", url: "/dashboard/coupons", keywords: "coupons discounts promo codes", icon: TicketPercent, scope: "staff", perm: "coupons", badge: "Plans" },
  { title: "Question Summary", subtitle: "Question bank breakdown", url: "/dashboard/questions", keywords: "questions summary bank analytics", icon: FileQuestion, scope: "staff", perm: "questions", badge: "Bank" },
  { title: "Manage Questions", subtitle: "Search, add & edit questions", url: "/dashboard/questions/all", keywords: "all questions filter search editor mcq", icon: FileQuestion, scope: "staff", perm: "questions", badge: "Bank", quick: true },
  { title: "Bulk Import", subtitle: "Import CSV/Word question files", url: "/dashboard/import", keywords: "import csv docx upload questions", icon: Layers, scope: "staff", perm: "import.add", badge: "Import" },
  { title: "Reported Questions", subtitle: "Questions flagged by students", url: "/dashboard/reports", keywords: "reports flagged errors questions", icon: ShieldAlert, scope: "staff", perm: "reports", badge: "Reports" },
  { title: "All Courses", subtitle: "Classes & entrance exams overview", url: "/dashboard/courses", keywords: "courses classes exams analytics", icon: GraduationCap, scope: "staff", perm: "courses", badge: "Courses" },
  { title: "Classes & Subjects", subtitle: "Catalog classes, boards & topics", url: "/dashboard/catalog", keywords: "catalog classes boards exams subjects chapters topics", icon: FolderTree, scope: "staff", perm: "catalog", badge: "Catalog" },
  { title: "Content Health", subtitle: "Topic question coverage", url: "/dashboard/content", keywords: "content health topics coverage", icon: HeartPulse, scope: "staff", perm: "content_health", badge: "Catalog" },
  { title: "Announcements", subtitle: "Write & publish news", url: "/dashboard/announcements", keywords: "announcements news notice publish schedule", icon: Megaphone, scope: "staff", perm: "announcements", badge: "Page" },
  { title: "Messages", subtitle: "Student tickets & contact inquiries", url: "/dashboard/messages", keywords: "messages tickets inquiries support", icon: Inbox, scope: "staff", perm: "messages", badge: "Support" },
  { title: "Test Settings", subtitle: "Defaults, marking & screen lock", url: "/dashboard/test-settings", keywords: "test settings config marking duration screen lock", icon: Settings, scope: "staff", perm: "test_settings", badge: "Settings" },
  { title: "Points & Badges", subtitle: "Points per test & badge tiers", url: "/dashboard/badges", keywords: "badges points tiers rules config", icon: Award, scope: "staff", perm: "badges", badge: "Settings" },
  { title: "Adaptive Engine", subtitle: "Difficulty scaling rules", url: "/dashboard/adaptive", keywords: "adaptive engine difficulty settings", icon: Compass, scope: "staff", perm: "adaptive", badge: "Settings" },
  { title: "Student Activity", subtitle: "Session & navigation events", url: "/dashboard/activity", keywords: "activity logs events sessions", icon: Activity, scope: "staff", perm: "activity", badge: "Log" },
  { title: "Staff Team & Roles", subtitle: "Admins, reviewers & custom roles", url: "/dashboard/team", keywords: "team staff admins reviewers roles permissions users", icon: UserCog, scope: "staff", perm: "team", superAdminOnly: true, badge: "Team", quick: true },
  { title: "My Profile", subtitle: "Staff name & contact number", url: "/dashboard/profile", keywords: "profile mobile name", icon: UserRound, scope: "staff", badge: "Account" },
  { title: "Account & Security", subtitle: "Password & 2-step sign-in", url: "/dashboard/account", keywords: "account password 2fa settings security", icon: KeyRound, scope: "staff", badge: "Account" },
];

/** Check whether the current user is allowed to see a page entry. */
export function canSeeSearchEntry(entry: SearchPageEntry, user: User | null | undefined, effectiveArea: "student" | "admin"): boolean {
  if (!user) return false;
  if (effectiveArea === "student" || user.role === "student") {
    return entry.scope === "student";
  }
  if (entry.scope !== "staff") return false;
  if (entry.superAdminOnly && user.role !== "super_admin") return false;
  if (entry.unless && can(user, entry.unless)) return false;
  if (entry.perm && !can(user, entry.perm)) return false;
  return true;
}

/** Permission-driven placeholder so new roles automatically get relevant search hints. */
export function searchPlaceholderFor(user: User | null | undefined, effectiveArea: "student" | "admin"): string {
  if (!user || effectiveArea === "student" || user.role === "student") {
    return "Search courses, subjects, topics, tests…";
  }
  if (user.role === "super_admin") {
    return "Search users, admins, reviewers, settings…";
  }
  const tokens: string[] = [];
  if (can(user, "review")) tokens.push("assigned questions", "reviews");
  if (can(user, "students")) tokens.push("students");
  if (can(user, "questions")) tokens.push("questions");
  if (can(user, "tests")) tokens.push("tests");
  if (can(user, "catalog") || can(user, "courses")) tokens.push("courses");
  if (can(user, "announcements")) tokens.push("announcements");
  if (can(user, "results")) tokens.push("results");
  if (can(user, "messages")) tokens.push("tickets");

  const unique = Array.from(new Set(tokens)).slice(0, 3);
  return unique.length ? `Search ${unique.join(", ")}…` : "Search workspace…";
}

/** Partial multi-token matching ranked by title prefix/match strength. */
export function filterPageEntries(query: string, user: User | null | undefined, effectiveArea: "student" | "admin", limit = 5): SearchPageEntry[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return [];

  const scored: { entry: SearchPageEntry; score: number }[] = [];
  for (const entry of SEARCH_PAGE_ENTRIES) {
    if (!canSeeSearchEntry(entry, user, effectiveArea)) continue;
    const title = entry.title.toLowerCase();
    const subtitle = entry.subtitle.toLowerCase();
    const keywords = entry.keywords.toLowerCase();
    const haystack = `${title} ${subtitle} ${keywords}`;
    if (!tokens.every((t) => haystack.includes(t))) continue;

    let score = 0;
    const full = tokens.join(" ");
    if (title === full) score += 100;
    else if (title.startsWith(full)) score += 60;
    else if (title.includes(full)) score += 35;
    if (tokens.every((t) => title.includes(t))) score += 20;
    scored.push({ entry, score });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.entry);
}

/** Top quick suggestions shown when focused before typing. */
export function suggestedSearchEntries(user: User | null | undefined, effectiveArea: "student" | "admin", limit = 4): SearchPageEntry[] {
  return SEARCH_PAGE_ENTRIES.filter((e) => e.quick && canSeeSearchEntry(e, user, effectiveArea)).slice(0, limit);
}

export function iconForSearchGroup(group: string): LucideIcon {
  const g = group.toLowerCase();
  if (g.includes("team") || g.includes("staff")) return UserCog;
  if (g.includes("student")) return Users;
  if (g.includes("result")) return ClipboardCheck;
  if (g.includes("log")) return ShieldAlert;
  if (g.includes("review")) return ShieldCheck;
  if (g.includes("question")) return FileQuestion;
  if (g.includes("test")) return ClipboardList;
  if (g.includes("topic")) return Target;
  if (g.includes("subject") || g.includes("course") || g.includes("class")) return GraduationCap;
  if (g.includes("announcement")) return Megaphone;
  if (g.includes("coupon")) return TicketPercent;
  if (g.includes("plan")) return Crown;
  if (g.includes("payment")) return IndianRupee;
  if (g.includes("message") || g.includes("ticket")) return Inbox;
  return Compass;
}
