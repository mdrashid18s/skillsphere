import { AuthRedirect } from "@/components/auth/AuthRedirect";
import { redirectToAuth, STATIC_EXPORT } from "@/utils/authRedirect";

/** Sign-in is the pop-up on the home page: this address opens it (and keeps ?next=). */
export default async function SigninPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (STATIC_EXPORT) return <AuthRedirect view="signin" keep={["next", "email"]} />;
  redirectToAuth("signin", await searchParams, ["next", "email"]);
}