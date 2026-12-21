"use client";

import { useEffect, useRef, useState } from "react";
import { FullPageLoader } from "@/components/common/Feedback";
import { openSection, safePath } from "@/services/handoff.service";
import { currentSection, SECTION_NAME, sectionForPath, type Section } from "@/utils/sectionSites";

/**
 * /handoff/open?next=/tests/entrance — leaving for the Classes or Entrance site. middleware.ts sends
 * every link to a page of the other site here, so one click shows at once that the site is opening and
 * the sign-in goes along, whichever link it was (card, menu, footer or a typed address).
 */
export default function OpenSectionPage() {
  const [section, setSection] = useState<Section | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const next = safePath(new URLSearchParams(window.location.search).get("next"));
    const url = new URL(next, window.location.origin);
    const wanted = sectionForPath(url.pathname, url.search);
    if (!wanted || wanted === currentSection()) {
      window.location.replace(next);
      return;
    }
    setSection(wanted);
    void openSection(wanted, next);
  }, []);

  return <FullPageLoader label={section ? `Opening ${SECTION_NAME[section]}…` : "Opening…"} />;
}
