import { redirectToAuth } from "@/utils/authRedirect";

/** Sign-up is the pop-up on the home page: this address opens it (and keeps a ?ref= referral code). */
export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirectToAuth("signup", await searchParams, ["ref", "email", "next"]);
}
