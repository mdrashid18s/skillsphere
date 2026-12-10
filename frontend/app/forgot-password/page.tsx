import { redirectToAuth } from "@/utils/authRedirect";

/** Forgot password now opens in the unified AuthModal pop-up (keeping ?email= and ?next=). */
export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirectToAuth("forgot", await searchParams, ["next", "email"]);
}
