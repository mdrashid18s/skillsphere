import { Skeleton } from "@/components/common/Feedback";

/** Shown inside the admin shell (menu and top bar stay) while the next admin page loads. */
export default function AdminPanelLoading() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <Skeleton className="h-7 w-48" />
      <Skeleton className="mt-2 h-4 w-72 max-w-full" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="rounded-2xl border border-navy-100 bg-white p-4 shadow-card no-hover sm:p-5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-4 h-7 w-16" />
          </div>
        ))}
      </div>
      <div className="mt-5 rounded-2xl border border-navy-100 bg-white p-4 shadow-card no-hover sm:p-5">
        <Skeleton className="h-4 w-40" />
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="mt-4 h-10 w-full" />
        ))}
      </div>
    </div>
  );
}
