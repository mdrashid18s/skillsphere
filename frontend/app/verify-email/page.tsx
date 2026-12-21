import { AuthRedirect } from "@/components/auth/AuthRedirect";
import { redirectToAuth, STATIC_EXPORT } from "@/utils/authRedirect";

/** Email verification is a step of the sign-up pop-up: this address opens it for ?email=. */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (STATIC_EXPORT) return <AuthRedirect view="verify" keep={["email", "next"]} />;
  redirectToAuth("verify", await searchParams, ["email", "next"]);
}