import { AuthRedirect } from "@/components/auth/AuthRedirect";
import { redirectToAuth, STATIC_EXPORT } from "@/utils/authRedirect";

/** Forgot password now opens in the unified AuthModal pop-up (keeping ?email= and ?next=). */
export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (STATIC_EXPORT) return <AuthRedirect view="forgot" keep={["next", "email"]} />;
  redirectToAuth("forgot", await searchParams, ["next", "email"]);
}