"use client";

import { type ReactNode } from "react";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { cn } from "@/utils/cn";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  align?: "left" | "right";
}

/** Client-side paginated table with numbered pages & rows-per-page selector (or `hidePagination` for server-paginated callers). */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  pageSize = 15,
  hidePagination = false,
  empty,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  pageSize?: number;
  hidePagination?: boolean;
  empty?: ReactNode;
}) {
  const pager = usePagination(rows, pageSize);
  const visible = hidePagination ? rows : pager.items;

  if (!rows.length) return <>{empty}</>;
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-y border-navy-100 bg-surface text-left text-[11px] uppercase tracking-[0.1em] text-navy-500">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn("px-4 py-3 font-semibold first:pl-5 last:pr-5", c.align === "right" && "text-right", c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-100">
            {visible.map((r) => (
              <tr key={rowKey(r)} className="transition hover:bg-primary-50/70">
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-4 py-3.5 align-middle text-navy-700 first:pl-5 last:pr-5", c.align === "right" && "text-right tabular-nums", c.className)}>
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!hidePagination && (
        <PaginationBar
          page={pager.page}
          pageSize={pager.pageSize}
          total={pager.total}
          onPageChange={pager.setPage}
          onPageSizeChange={pager.setPageSize}
          pageSizeOptions={[10, 15, 25, 50]}
        />
      )}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      className="h-10 w-full rounded-xl border border-navy-200 bg-white px-3.5 text-sm placeholder:text-navy-400 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100 sm:w-72"
    />
  );
}

export const selectSm = "h-10 rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-800 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100";
