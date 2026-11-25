import { redirect } from "next/navigation";

/** There is one sign-in page for everyone; it sends the super admin to /super-admin. */
export default function SuperAdminSigninPage() {
  redirect("/signin?next=/super-admin");
}
