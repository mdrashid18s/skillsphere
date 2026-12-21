import { AuthRedirect } from "@/components/auth/AuthRedirect";
import { redirectToAuth, STATIC_EXPORT } from "@/utils/authRedirect";

/** Sign-up is the pop-up on the home page: this address opens it (and keeps a ?ref= referral code). */
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (STATIC_EXPORT) return <AuthRedirect view="signup" keep={["ref", "email", "next"]} />;
  redirectToAuth("signup", await searchParams, ["ref", "email", "next"]);
}