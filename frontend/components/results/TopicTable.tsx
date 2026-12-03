"use client";

import type { TopicPerformance } from "@/types/result";
import { STATUS, masteryTone } from "@/components/charts/palette";
import { PaginationBar, usePagination } from "@/components/common/Pagination";

export function TopicTable({ rows }: { rows: TopicPerformance[] }) {
  const pager = usePagination(rows, 10);

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="border-b border-navy-100 text-left text-xs uppercase tracking-wide text-navy-400">
              <th className="py-2.5 pr-4 font-semibold">Topic</th>
              <th className="px-2 py-2.5 text-right font-semibold">Correct</th>
              <th className="px-2 py-2.5 text-right font-semibold">Wrong</th>
              <th className="px-2 py-2.5 text-right font-semibold">Skipped</th>
              <th className="py-2.5 pl-4 font-semibold">Accuracy</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-100">
            {pager.items.map((r) => {
              const attempted = r.correct + r.incorrect;
              const tone = masteryTone(r.accuracy);
              return (
                <tr key={r.topic}>
                  <td className="py-3 pr-4 font-medium text-navy-900">{r.topic}</td>
                  <td className="px-2 py-3 text-right tabular-nums text-navy-700">{r.correct}</td>
                  <td className="px-2 py-3 text-right tabular-nums text-navy-700">{r.incorrect}</td>
                  <td className="px-2 py-3 text-right tabular-nums text-navy-700">{r.unattempted}</td>
                  <td className="py-3 pl-4">
                    {attempted ? (
                      <div className="flex items-center gap-3">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-navy-100">
                          <div className="h-full rounded-full" style={{ width: `${Math.max(3, r.accuracy)}%`, backgroundColor: STATUS[tone] }} />
                        </div>
                        <span className="tabular-nums font-semibold text-navy-900">{r.accuracy}%</span>
                      </div>
                    ) : (
                      <span className="text-navy-400">Not attempted</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <PaginationBar
        page={pager.page}
        pageSize={pager.pageSize}
        total={pager.total}
        onPageChange={pager.setPage}
        onPageSizeChange={pager.setPageSize}
        pageSizeOptions={[10, 20, 50]}
        className="-mx-6 -mb-6 mt-4"
      />
    </div>
  );
}
