"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/utils/cn";

/** Build compact page numbers with `"..."` gaps, e.g. `[1, "...", 4, 5, 6, "...", 20]`. */
function pageNumbers(current: number, totalPages: number): (number | "dots")[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const out: (number | "dots")[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(totalPages - 1, current + 1);

  if (left > 2) out.push("dots");
  for (let p = left; p <= right; p++) out.push(p);
  if (right < totalPages - 1) out.push("dots");
  out.push(totalPages);
  return out;
}

/** Client-side pagination state with automatic page clamping when filters shrink the list. */
export function usePagination<T>(items: T[], defaultSize = 15) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(defaultSize);
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, page), pages);

  const slice = useMemo(
    () => items.slice((safePage - 1) * pageSize, safePage * pageSize),
    [items, safePage, pageSize],
  );

  const setPageSize = (next: number) => {
    setPageSizeState(next);
    setPage(1);
  };

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    total: items.length,
    pages,
    items: slice,
  };
}

/**
 * Clean, easy-to-use pagination bar for both client-side and server-side paginated lists.
 * Shows range count, optional per-page selector, Previous/Next arrows, and clickable page numbers.
 */
export function PaginationBar({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  loading = false,
  className,
}: {
  /** 1-indexed current page. */
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
  pageSizeOptions?: number[];
  loading?: boolean;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(page));
  const skipBlurRef = useRef(false);

  useEffect(() => {
    if (!editing) setDraft(String(page));
  }, [page, editing]);

  if (total <= 0) return null;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  const minOption = Math.min(...pageSizeOptions, pageSize);

  // Hide footer only when there is a single short page and no page-size switching needed.
  if (pages <= 1 && (!onPageSizeChange || total <= minOption)) return null;

  const start = (current - 1) * pageSize + 1;
  const end = Math.min(total, current * pageSize);
  const nums = pageNumbers(current, pages);

  const commitPage = (raw: string) => {
    setEditing(false);
    const parsed = parseInt(raw, 10);
    if (!Number.isFinite(parsed)) {
      setDraft(String(current));
      return;
    }
    const target = Math.min(Math.max(1, parsed), pages);
    setDraft(String(target));
    if (target !== current) onPageChange(target);
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-t border-navy-100 px-4 py-3 text-sm text-navy-500 sm:px-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Showing{" "}
          <span className="font-semibold tabular-nums text-navy-800">
            {start.toLocaleString("en-IN")}–{end.toLocaleString("en-IN")}
          </span>{" "}
          of{" "}
          <span className="font-semibold tabular-nums text-navy-800">
            {total.toLocaleString("en-IN")}
          </span>
          {loading && <span className="ml-2 text-navy-400">· updating…</span>}
        </span>

        {onPageSizeChange && total > minOption && (
          <label className="inline-flex items-center gap-1.5 text-xs text-navy-500">
            <span>Rows</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Rows per page"
              className="h-8 rounded-lg border border-navy-200 bg-white px-2 text-xs font-medium text-navy-700 focus:border-primary-400 focus:outline-none"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {pages > 1 && (
        <nav className="flex min-w-0 flex-wrap items-center gap-1" aria-label="Pagination">
          <button
            type="button"
            onClick={() => onPageChange(current - 1)}
            disabled={current <= 1 || loading}
            className="grid h-8 w-8 place-items-center rounded-lg border border-navy-200 bg-white text-navy-600 transition hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          {nums.map((n, idx) =>
            n === "dots" ? (
              <span key={`dots-${idx}`} className="px-1.5 text-xs text-navy-400 select-none" aria-hidden>
                …
              </span>
            ) : n === current ? (
              <input
                key={`current-${n}`}
                type="text"
                inputMode="numeric"
                value={editing ? draft : String(current)}
                disabled={loading}
                aria-current="page"
                aria-label={`Current page ${current} of ${pages}. Type a page number and press Enter to jump.`}
                title={`Page ${current} of ${pages} — click & type a page number`}
                style={{ width: `${Math.max(2, (editing ? draft : String(current)).length + 1.5)}ch` }}
                onFocus={(e) => {
                  skipBlurRef.current = false;
                  setDraft(String(current));
                  setEditing(true);
                  const el = e.currentTarget;
                  requestAnimationFrame(() => el.select());
                }}
                onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))}
                onBlur={() => {
                  if (skipBlurRef.current) {
                    skipBlurRef.current = false;
                    return;
                  }
                  commitPage(draft);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    skipBlurRef.current = true;
                    commitPage(draft);
                    e.currentTarget.blur();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    skipBlurRef.current = true;
                    setEditing(false);
                    setDraft(String(current));
                    e.currentTarget.blur();
                  }
                }}
                className="h-8 min-w-[32px] rounded-lg bg-accent-400 px-1.5 text-center text-xs font-semibold tabular-nums text-white shadow-sm transition focus:border focus:border-accent-400 focus:bg-white focus:text-navy-900 focus:outline-none focus:ring-2 focus:ring-accent-400/30 disabled:cursor-not-allowed disabled:opacity-60"
              />
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => onPageChange(n)}
                disabled={loading}
                className="grid h-8 min-w-[32px] place-items-center rounded-lg border border-navy-200 bg-white px-2 text-xs font-semibold tabular-nums text-navy-700 transition hover:bg-navy-50"
              >
                {n}
              </button>
            ),
          )}

          <button
            type="button"
            onClick={() => onPageChange(current + 1)}
            disabled={current >= pages || loading}
            className="grid h-8 w-8 place-items-center rounded-lg border border-navy-200 bg-white text-navy-600 transition hover:bg-navy-50 disabled:cursor-not-allowed disabled:opacity-40"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </nav>
      )}
    </div>
  );
}
