"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/utils/cn";

/** An email is drawn this wide, then made smaller to fit. A phone gets the email's own phone layout, so it stays readable. */
const WIDTH = 640;
const PHONE_WIDTH = 400;

/**
 * A finished email in a frame of its own, to look at: its styles can't touch the page, and no script in it can run
 * (there is no "allow-scripts"). "allow-same-origin" keeps the frame in the page's own process: Chrome draws
 * a fully closed frame apart from the page, blurred and in the wrong size in a phone view.
 * The frame is as tall as the email, so the page or popup around it scrolls; `crop` shows only what fits in `className`.
 */
export function EmailFrame({ html, title, crop = false, className }: { html: string; title: string; crop?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<ResizeObserver | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0, phone: false });
  const [emailHeight, setEmailHeight] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight, phone: window.innerWidth < 640 }));
    ro.observe(el);
    return () => {
      ro.disconnect();
      body.current?.disconnect();
    };
  }, []);

  /** Follow the height of the email, also when its pictures come in or it gets narrower. */
  const follow = (frame: HTMLIFrameElement) => {
    body.current?.disconnect();
    const page = frame.contentDocument?.body;
    if (!page || crop) return;
    body.current = new ResizeObserver(() => setEmailHeight(page.offsetHeight));
    body.current.observe(page);
  };

  const drawn = crop ? (size.phone ? PHONE_WIDTH : WIDTH) : size.width > 480 ? WIDTH : size.width;
  const scale = size.width ? Math.min(1, size.width / drawn) : 1;
  const height = crop ? size.height / scale : emailHeight || 480;
  return (
    <div ref={box} className={cn("relative overflow-hidden bg-navy-50", className)} style={crop ? undefined : { height: height * scale }}>
      {size.width > 0 && (
        <iframe
          title={title}
          sandbox="allow-same-origin"
          srcDoc={html}
          tabIndex={-1}
          scrolling="no"
          onLoad={(e) => follow(e.currentTarget)}
          className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
          style={{ width: size.width / scale, height, transform: scale < 1 ? `scale(${scale})` : undefined }}
        />
      )}
    </div>
  );
}
