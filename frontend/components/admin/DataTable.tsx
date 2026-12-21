"use client";

import { Fragment, type MouseEvent, type ReactNode } from "react";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { cn } from "@/utils/cn";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
  align?: "left" | "right";
  /**
   * On phones each row is a compact card:
   *   [title …………………… badge  actions]
   *   Label      value
   *   Label      value
   * Default: the first column is the title, a "Status" column the badge, a column without a header
   * (or "Actions") the actions at the top right, the rest "label value" pairs, one per line with the
   * labels in an aligned column. "full" = same as a pair; "footer" = actions in a row of their own at
   * the bottom (for wide text buttons); "hide" = left out on phones.
   */
  mobile?: "title" | "badge" | "actions" | "pair" | "full" | "footer" | "hide";
}

type MobileRole = NonNullable<Column<unknown>["mobile"]>;

function mobileRole<T>(c: Column<T>, i: number): MobileRole {
  if (c.mobile) return c.mobile;
  if (i === 0) return "title";
  if (/^status$/i.test(c.header.trim())) return "badge";
  if (!c.header.trim() || c.header === "Actions") return "actions";
  return "pair";
}

/**
 * Client-side paginated table with numbered pages & rows-per-page selector (or `hidePagination` for
 * server-paginated callers). On phones (below md) the rows show as compact cards instead of a wide table.
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  pageSize = 15,
  hidePagination = false,
  empty,
  renderExpanded,
  onRowClick,
  isRowClickable,
  dense = false,
  cards = false,
  renderCard,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string;
  pageSize?: number;
  hidePagination?: boolean;
  empty?: ReactNode;
  renderExpanded?: (row: T) => ReactNode;
  onRowClick?: (row: T) => void;
  isRowClickable?: (row: T) => boolean;
  /** Shorter rows (less padding). */
  dense?: boolean;
  /** Below lg: each row its own card with a gap between, instead of lines between rows (put the table outside any card there). */
  cards?: boolean;
  /** Below lg: draw each row's whole card yourself (the columns are then used only for the lg+ table). */
  renderCard?: (row: T) => ReactNode;
}) {
  const pager = usePagination(rows, pageSize);
  const visible = hidePagination ? rows : pager.items;

  if (!rows.length) return <>{empty}</>;
  const roles = columns.map((c, i) => mobileRole(c, i));
  const pick = (role: MobileRole) => columns.filter((_, i) => roles[i] === role);
  return (
    <div>
      {/* Phones and tablets (below lg): one row per line, or with `cards` a separate card per row (no lines between). */}
      <ul className={cn("lg:hidden", cards || renderCard ? "space-y-1.5" : "divide-y divide-navy-100 border-y border-navy-100")}>
        {visible.map((r) => {
          const key = rowKey(r);
          const expanded = renderExpanded?.(r);
          const clickable = onRowClick && (isRowClickable ? isRowClickable(r) : true);
          const footer = pick("footer");
          const side = [...pick("badge"), ...pick("actions")];
          const pairs = columns.filter((_, i) => roles[i] === "pair" || roles[i] === "full");
          // Taps on buttons in the card don't also open the row.
          const keep = (e: MouseEvent) => clickable && e.stopPropagation();
          if (renderCard)
            return (
              <li
                key={key}
                onClick={clickable ? () => onRowClick(r) : undefined}
                className={cn("rounded-2xl border border-navy-100 bg-white p-3 shadow-sm", clickable && "cursor-pointer active:bg-primary-50/70")}
              >
                {renderCard(r)}
              </li>
            );
          return (
            <li key={key} className={cn(cards && "overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-sm", expanded && "bg-primary-50/40")}>
              <div
                onClick={clickable ? () => onRowClick(r) : undefined}
                className={cn("px-3.5", dense ? "py-2" : "py-2.5", clickable && "cursor-pointer active:bg-primary-50/70")}
              >
                {/* A card with only a title line centres its badge and actions on it; with details below they sit at the top. */}
                <div className={cn("flex gap-2", pairs.length ? "items-start" : "items-center")}>
                  <div className="min-w-0 flex-1 text-sm text-navy-800">
                    {pick("title").map((c) => (
                      <div key={c.key} className="min-w-0 break-words [&_.truncate]:whitespace-normal [&_.truncate]:[overflow:visible]">
                        {c.cell(r)}
                      </div>
                    ))}
                  </div>
                  {side.length > 0 && (
                    <div className={cn("-mr-2 flex shrink-0 items-center gap-1", pairs.length && "-my-1")} onClick={keep}>
                      {side.map((c) => (
                        <div key={c.key} className="flex items-center">
                          {c.cell(r)}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                {pairs.length > 0 && (
                  // One line per detail, the labels in a column of the same width in every card, so the
                  // values line up down the list (no pairs jumping between lines).
                  // Tablets (sm–lg): two "label value" pairs per line; a "full" pair starts its own line.
                  <dl className="mt-2 grid grid-cols-[6.25rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 sm:grid-cols-[6.25rem_minmax(0,1fr)_6.25rem_minmax(0,1fr)]">
                    {pairs.map((c, pi) => (
                      <Fragment key={c.key}>
                        <dt className={cn("text-[12px] leading-5 text-navy-400", (roles[columns.indexOf(c)] === "full" || pi === 0) && "sm:col-start-1")}>{c.header}</dt>
                        <dd className={cn("min-w-0 break-words text-[13px] font-medium leading-5 text-navy-700 [&_.badge]:align-middle", roles[columns.indexOf(c)] === "full" && "sm:col-span-3")}>{c.cell(r)}</dd>
                      </Fragment>
                    ))}
                  </dl>
                )}
                {footer.length > 0 && (
                  // Hidden when every footer cell rendered nothing (e.g. a row without actions).
                  <div className="mt-2 hidden flex-wrap items-center justify-end gap-2 has-[>div:not(:empty)]:flex" onClick={keep}>
                    {footer.map((c) => (
                      <div key={c.key} className="min-w-0">
                        {c.cell(r)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {expanded && <div className="bg-surface/75">{expanded}</div>}
            </li>
          );
        })}
      </ul>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-navy-100 bg-surface text-left text-[11px] uppercase tracking-[0.1em] text-navy-500">
              {columns.map((c) => (
                <th key={c.key} scope="col" className={cn("whitespace-nowrap px-2.5 py-2.5 font-semibold first:pl-4 last:pr-4 xl:px-4 xl:first:pl-5 xl:last:pr-5", c.align === "right" && "text-right", c.className)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-navy-100">
            {visible.map((r) => {
              const key = rowKey(r);
              const expanded = renderExpanded?.(r);
              const clickable = onRowClick && (isRowClickable ? isRowClickable(r) : true);
              return (
                <Fragment key={key}>
                  <tr
                    onClick={clickable ? () => onRowClick(r) : undefined}
                    className={cn("transition hover:bg-primary-50/70", clickable && "cursor-pointer", expanded && "bg-primary-50/40")}
                  >
                    {columns.map((c) => (
                      <td key={c.key} className={cn("px-2.5 align-middle xl:px-4", dense ? "py-2" : "py-2.5", " text-navy-700 first:pl-4 last:pr-4 xl:first:pl-5 xl:last:pr-5", c.align === "right" && "text-right tabular-nums", c.className)}>
                        {c.cell(r)}
                      </td>
                    ))}
                  </tr>
                  {expanded && (
                    <tr className="bg-surface/75">
                      <td colSpan={columns.length} className="p-0">
                        {expanded}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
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

// text-ellipsis: in a narrow phone column a long option ends in "…" instead of being cut mid-letter.
export const selectSm = "h-10 text-ellipsis rounded-xl border border-navy-200 bg-white px-3 text-sm text-navy-800 focus:border-primary-400 focus:outline-none focus:ring-4 focus:ring-primary-100";
