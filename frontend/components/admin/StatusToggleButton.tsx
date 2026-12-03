"use client";

import { Loader2 } from "lucide-react";
import { Badge } from "@/components/common/Badge";

type BadgeTone = "neutral" | "primary" | "accent" | "success" | "warning" | "danger";

/**
 * Clickable status pill for admin tables/cards so a single row can toggle Active ↔ Inactive
 * without refreshing the rest of the list.
 */
export function StatusToggleButton({
  active,
  busy = false,
  label,
  tone,
  title,
  ariaLabel,
  onToggle,
}: {
  active: boolean;
  busy?: boolean;
  label?: string;
  tone?: BadgeTone;
  title?: string;
  ariaLabel?: string;
  onToggle: () => void;
}) {
  const resolvedLabel = label ?? (active ? "Active" : "Inactive");
  const resolvedTone: BadgeTone = tone ?? (active ? "success" : "danger");

  return (
    <button
      type="button"
      disabled={busy}
      onClick={onToggle}
      title={title ?? (active ? "Click to mark Inactive" : "Click to mark Active")}
      aria-label={ariaLabel ?? (active ? "Mark Inactive" : "Mark Active")}
      className="cursor-pointer disabled:cursor-wait"
    >
      <Badge
        tone={resolvedTone}
        className="transition hover:opacity-80"
        icon={busy ? <Loader2 className="h-3 w-3 animate-spin" /> : undefined}
      >
        {resolvedLabel}
      </Badge>
    </button>
  );
}
