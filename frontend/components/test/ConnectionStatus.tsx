"use client";

import { CloudOff, Loader2, RefreshCw, Wifi, WifiOff } from "lucide-react";
import type { SyncStatus } from "@/hooks/useExamSession";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { cn } from "@/utils/cn";

export function ConnectionStatus({ sync, onRetry }: { sync: SyncStatus; onRetry: () => void }) {
  const online = useOnlineStatus();
  const state = !online || sync === "offline" ? "offline" : sync;
  const map = {
    saved: { icon: Wifi, text: "All answers saved", cls: "text-success-700 bg-success-50" },
    saving: { icon: Loader2, text: "Saving…", cls: "text-primary-700 bg-primary-50" },
    offline: { icon: WifiOff, text: "Offline — answers saved on this device", cls: "text-warning-700 bg-warning-50" },
    error: { icon: CloudOff, text: "Couldn’t save — retrying", cls: "text-danger-700 bg-danger-50" },
  } as const;
  const m = map[state];
  return (
    <div className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", m.cls)} role="status" aria-live="polite">
      <m.icon className={cn("h-3.5 w-3.5", state === "saving" && "animate-spin")} aria-hidden />
      <span className="hidden sm:inline">{m.text}</span>
      {(state === "error" || state === "offline") && (
        <button onClick={onRetry} className="ml-1 rounded p-0.5 hover:bg-black/5" aria-label="Retry saving now">
          <RefreshCw className="h-3 w-3" />
        </button>
      )}
    </div>
  );
}
