import { FullPageLoader } from "@/components/common/Feedback";

/** Shown inside the admin shell (menu and top bar stay) while the next admin page loads; gone once it is ready. */
export default function AdminPanelLoading() {
  return <FullPageLoader />;
}
