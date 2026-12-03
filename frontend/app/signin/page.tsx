import { redirectToAuth } from "@/utils/authRedirect";

/** Sign-in is the pop-up on the home page: this address opens it (and keeps ?next=). */
export default async function SigninPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirectToAuth("signin", await searchParams, ["next", "email"]);
}
