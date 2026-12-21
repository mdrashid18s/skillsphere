"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { withBase } from "@/utils/paths";

/**
 * Full-screen dark hero background that plays 5 classroom clips one after another, on repeat.
 *
 * Two stacked <video> elements: one is visible and playing; the other silently preloads the next
 * clip. Shortly before the visible clip ends, the preloaded one starts and the two crossfade, so
 * there is never a hard cut or a frozen frame. The finished element only swaps to the clip after
 * that once the fade is over (changing src mid-fade would flash).
 *
 * Smoothness:
 *  - each video sits on its own GPU layer (translateZ + will-change) so the gradient overlay and
 *    the sticky navbar never force the video to repaint;
 *  - playback pauses when the hero is off-screen or the tab is hidden (no wasted decoding).
 *
 * Footage (all Pexels License — free for commercial use, no attribution required), re-encoded to
 * 1080p / 25 fps H.264, no audio, ~8–9 s each:
 *  1. Students Engaged in Computer Lab Learning — Legacy of Fire  https://www.pexels.com/video/31667523/
 *  2. Young Women Studying on Computers in Classroom — Legacy of Fire  https://www.pexels.com/video/31667566/
 *  3. Students Studying Together in Classroom — Mikhail Nilov  https://www.pexels.com/video/9198424/
 *  4. Teacher Assisting Students in Computer Lab — Legacy of Fire  https://www.pexels.com/video/31667353/
 *  5. Teacher Guiding Students in Computer Lab — Legacy of Fire  https://www.pexels.com/video/31667579/
 */
const CLIPS = [1, 2, 3, 4, 5].map((n) => ({ src: withBase(`/hero/hero-${n}.mp4`), poster: withBase(`/hero/hero-${n}-poster.jpg`) }));

/** Crossfade length in seconds. */
const FADE = 1.2;

type Slot = 0 | 1;

export function HeroBackground() {
  const reduceMotion = useReducedMotion();
  // Which clip each of the two <video> elements holds, and which element is in front.
  const [clipOf, setClipOf] = useState<[number, number]>([0, 1]);
  const [front, setFront] = useState<Slot>(0);
  const root = useRef<HTMLDivElement>(null);
  const videos = useRef<[HTMLVideoElement | null, HTMLVideoElement | null]>([null, null]);
  const switching = useRef(false);
  const visible = useRef(true);
  const frontRef = useRef<Slot>(0);
  frontRef.current = front;

  const play = (v: HTMLVideoElement | null) => {
    if (!v) return;
    v.muted = true;
    v.play().catch(() => undefined);
  };

  // Start the first clip (muted autoplay; if the browser blocks it, the poster image stays).
  useEffect(() => {
    if (!reduceMotion) play(videos.current[0]);
  }, [reduceMotion]);

  // Pause while the hero is off-screen or the tab is in the background.
  useEffect(() => {
    if (reduceMotion || !root.current) return;
    const sync = () => {
      const v = videos.current[frontRef.current];
      if (!v) return;
      if (visible.current && document.visibilityState === "visible") play(v);
      else v.pause();
    };
    const io = new IntersectionObserver(([e]) => {
      visible.current = !!e?.isIntersecting;
      sync();
    });
    io.observe(root.current);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [reduceMotion]);

  const advance = useCallback((slot: Slot) => {
    if (slot !== frontRef.current || switching.current) return;
    switching.current = true;
    const next: Slot = slot === 0 ? 1 : 0;
    const nv = videos.current[next];
    if (nv) {
      nv.currentTime = 0;
      play(nv);
    }
    setFront(next);
    // After the fade, the element that just finished preloads the clip after the one now playing.
    window.setTimeout(() => {
      setClipOf((c) => {
        const out: [number, number] = [c[0], c[1]];
        out[slot] = (c[next] + 1) % CLIPS.length;
        return out;
      });
      switching.current = false;
    }, FADE * 1000 + 100);
  }, []);

  const onTimeUpdate = (slot: Slot) => {
    const v = videos.current[slot];
    if (v && v.duration && v.duration - v.currentTime <= FADE) advance(slot);
  };

  return (
    <div ref={root} className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-navy-950" aria-hidden>
      {reduceMotion ? (
        // Users who prefer reduced motion get a still frame only.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={CLIPS[0]?.poster} alt="" className="h-full w-full object-cover opacity-80" />
      ) : (
        ([0, 1] as Slot[]).map((slot) => {
          const clip = CLIPS[clipOf[slot]] ?? CLIPS[0]!;
          return (
            <video
              key={slot}
              ref={(node) => {
                videos.current[slot] = node;
              }}
              src={clip.src}
              poster={slot === 0 ? CLIPS[0]?.poster : undefined}
              style={{ transitionDuration: `${FADE}s`, transform: "translate3d(0,0,0)", backfaceVisibility: "hidden" }}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity ease-in-out will-change-[opacity] ${slot === front ? "opacity-80" : "opacity-0"}`}
              muted
              playsInline
              preload="auto"
              disablePictureInPicture
              onTimeUpdate={() => onTimeUpdate(slot)}
              onEnded={() => advance(slot)}
            />
          );
        })
      )}
      {/* Dark shade: strongest behind the headline (left), lighter on the right so the classroom shows. */}
      <div className="absolute inset-0 bg-gradient-to-r from-navy-950/90 via-navy-950/60 to-navy-950/20" style={{ transform: "translate3d(0,0,0)" }} />
      <div className="absolute inset-0 bg-gradient-to-b from-navy-950/50 via-transparent to-navy-950/70" style={{ transform: "translate3d(0,0,0)" }} />
    </div>
  );
}
