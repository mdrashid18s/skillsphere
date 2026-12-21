"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FullPageLoader } from "@/components/common/Feedback";
import { useAuth } from "@/contexts/AuthContext";
import { handoffService, safePath } from "@/services/handoff.service";
import { tokenStore } from "@/services/http";

/**
 * /handoff#code=…&next=/dashboard — arriving from the main site on the Classes or Entrance site: the
 * one-time code becomes this site's own sign-in, then the page asked for opens. The code is in the #part
 * (never sent to a server) and is removed from the address at once.
 */
export default function HandoffPage() {
  const { acceptSession } = useAuth();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const code = params.get("code") ?? "";
    const next = safePath(params.get("next"));
    window.history.replaceState(null, "", "/handoff");
    if (!code) {
      window.location.replace(next);
      return;
    }
    handoffService
      .redeem(code)
      .then((session) => {
        acceptSession(session, true);
        // A full load, so the screens for this user (student portal or admin panel) are served.
        window.location.replace(next);
      })
      .catch(() => {
        // Already signed in on this site: the page asked for still opens.
        if (tokenStore.get()) window.location.replace(next);
        else setFailed(true);
      });
  }, [acceptSession]);

  if (!failed) return <FullPageLoader label="Signing you in…" />;
  return (
    <main id="main" className="grid min-h-screen place-items-center bg-surface px-4">
      <div className="w-full max-w-sm rounded-2xl border border-navy-100 bg-white p-6 text-center shadow-card">
        <h1 className="text-lg font-bold text-navy-900">Link expired</h1>
        <p className="mt-1 text-sm text-navy-500">Please sign in again.</p>
        <Link href="/?auth=signin" className="mt-4 inline-flex h-10 items-center justify-center rounded-xl bg-navy-900 px-5 text-sm font-semibold text-white hover:bg-navy-800">
          Sign in
        </Link>
      </div>
    </main>
  );
}
