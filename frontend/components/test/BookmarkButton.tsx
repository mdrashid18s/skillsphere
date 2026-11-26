"use client";

import { useEffect, useState } from "react";
import { BookmarkCheck, BookmarkPlus } from "lucide-react";
import { bookmarkService } from "@/services/features.service";
import { useToast } from "@/contexts/ToastContext";
import { track } from "@/utils/tracker";
import { DEMO_MODE } from "@/utils/config";
import { cn } from "@/utils/cn";

/* One shared list of saved question ids for every button on the page (loaded once). */
let saved: Set<string> | null = null;
let loading: Promise<Set<string>> | null = null;
const EVENT = "ss-bookmarks";

function load(): Promise<Set<string>> {
  if (saved) return Promise.resolve(saved);
  loading ??= bookmarkService
    .ids()
    .then((ids) => (saved = new Set(ids)))
    .catch(() => (saved = new Set()));
  return loading;
}

/** "Save question" toggle used in the test, the review and the mistakes page. */
export function BookmarkButton({ questionId, compact = false, className }: { questionId: string; compact?: boolean; className?: string }) {
  const toast = useToast();
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (DEMO_MODE) return;
    let alive = true;
    const sync = () => load().then((s) => alive && setOn(s.has(questionId)));
    sync();
    window.addEventListener(EVENT, sync);
    return () => {
      alive = false;
      window.removeEventListener(EVENT, sync);
    };
  }, [questionId]);

  if (DEMO_MODE) return null;

  const toggle = async () => {
    setBusy(true);
    const next = !on;
    setOn(next);
    try {
      if (next) await bookmarkService.save(questionId);
      else await bookmarkService.remove(questionId);
      const s = await load();
      if (next) s.add(questionId);
      else s.delete(questionId);
      window.dispatchEvent(new Event(EVENT));
      track({ category: "practice", action: next ? "bookmark" : "unbookmark", label: questionId });
      if (next) toast.success("Question saved", "Find it later under Saved Questions.");
    } catch (e) {
      setOn(!next);
      toast.error("Couldn’t save the question", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const Icon = on ? BookmarkCheck : BookmarkPlus;
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={on}
      title={on ? "Saved — click to remove" : "Save this question to revise later"}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition disabled:opacity-60",
        on ? "border-accent-300 bg-accent-50 text-accent-800" : "border-navy-200 bg-white text-navy-600 hover:border-accent-300 hover:text-accent-800",
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {!compact && (on ? "Saved" : "Save")}
    </button>
  );
}
