import { redirectToAuth } from "@/utils/authRedirect";

/** Email verification is a step of the sign-up pop-up: this address opens it for ?email=. */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirectToAuth("verify", await searchParams, ["email", "next"]);
}
