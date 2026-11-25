"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  align?: "left" | "right";
}

/** Simple client-side paginated table. Server-side pagination plugs in via the same props later. */
export function DataTable<T>({ rows, columns, rowKey, pageSize = 12, empty }: { rows: T[]; columns: Column<T>[]; rowKey: (r: T) => string; pageSize?: number; empty?: ReactNode }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages - 1);
  const slice = useMemo(() => rows.slice(current * pageSize, current * pageSize + pageSize), [rows, current, pageSize]);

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
            {slice.map((r) => (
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
      <div className="flex items-center justify-between border-t border-navy-100 px-5 py-3 text-sm text-navy-500">
        <span>
          Showing <span className="font-semibold text-navy-800">{current * pageSize + 1}–{Math.min(rows.length, (current + 1) * pageSize)}</span> of <span className="font-semibold text-navy-800">{rows.length}</span>
        </span>
        <div className="flex items-center gap-1">
          <button onClick={() => setPage(current - 1)} disabled={current === 0} className="grid h-8 w-8 place-items-center rounded-lg border border-navy-200 bg-white text-navy-600 hover:bg-navy-50 disabled:opacity-40" aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-2.5 tabular-nums text-navy-700">
            {current + 1} / {pages}
          </span>
          <button onClick={() => setPage(current + 1)} disabled={current >= pages - 1} className="grid h-8 w-8 place-items-center rounded-lg border border-navy-200 bg-white text-navy-600 hover:bg-navy-50 disabled:opacity-40" aria-label="Next page">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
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
