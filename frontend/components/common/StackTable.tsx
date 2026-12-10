"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/utils/cn";

/**
 * Tables on phones. Put a plain <table> inside an element with the class `stack-table` (or use
 * <StackTable>): on tablets and up it is the normal table (scrolling sideways if it is wider than the
 * screen); on phones (below 768px) every row becomes a compact card, each cell with its column name as
 * a label (styles: `.stack-table` in globals.css).
 *
 * The labels are read from the table's header row by <StackTableLabels />, mounted once in the root
 * layout, so the table itself needs no changes. Header cells with no text (e.g. an actions column) give
 * unlabelled cells, shown full width at the bottom. `data-stack="title"` on a header (or cell) makes that
 * column the card's title (default: the first), `"full"` gives it a whole line, `"hide"` leaves it out
 * on phones.
 */
export function StackTable({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("stack-table overflow-x-auto", className)}>{children}</div>;
}

function labelTables() {
  document.querySelectorAll(".stack-table table").forEach((table) => {
    const heads = [...table.querySelectorAll(":scope > thead > tr:last-child > th")];
    if (!heads.length) return;
    const names: { text: string; stack: string | null }[] = [];
    heads.forEach((th) => {
      const span = Number(th.getAttribute("colspan")) || 1;
      for (let i = 0; i < span; i++) names.push({ text: (th.textContent ?? "").trim(), stack: th.getAttribute("data-stack") });
    });
    table.querySelectorAll(":scope > tbody > tr").forEach((tr) => {
      let col = 0;
      for (const cell of tr.children) {
        const span = Number(cell.getAttribute("colspan")) || 1;
        if (span > 1) cell.setAttribute("data-wide", "");
        const head = names[col];
        if (head && cell.getAttribute("data-label") !== head.text) cell.setAttribute("data-label", head.text);
        if (head?.stack && !cell.hasAttribute("data-stack")) cell.setAttribute("data-stack", head.stack);
        col += span;
      }
    });
  });
}

/** Mounted once (root layout): labels the cells of every `.stack-table` table, now and as rows change. */
export function StackTableLabels() {
  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        labelTables();
      });
    };
    schedule();
    // Only added / removed nodes are watched, so setting the labels doesn't trigger it again.
    const watch = new MutationObserver(schedule);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}
