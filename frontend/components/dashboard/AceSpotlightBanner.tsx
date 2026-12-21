"use client";

import { useEffect, useRef, useState } from "react";
import { withBase } from "@/utils/paths";

const TRAIL_IMAGES = [
  "/ace/trail-1.svg",
  "/ace/trail-2.svg",
  "/ace/trail-3.svg",
  "/ace/trail-4.svg",
  "/ace/trail-5.svg",
  "/ace/trail-6.svg",
  "/ace/trail-7.svg",
] as const;

const MAX_TRAIL_ITEMS = 7;
const MIN_SPAWN_DISTANCE_PX = 34;
const ITEM_LIFETIME_MS = 1750;

interface TrailItem {
  id: number;
  x: number;
  y: number;
  src: string;
  rotation: number;
  createdAt: number;
}

interface AceSpotlightBannerProps {
  courseName?: string | null;
}

function formatHeadlineSubject(courseName?: string | null): string {
  const clean = courseName?.trim();
  if (!clean) return "your exam";
  if (/^(the|class)\s+/i.test(clean)) return clean;
  return `the ${clean}`;
}

/**
 * Full-width dark-navy hero banner placed at the bottom of the student dashboard.
 * Matches the portal's midnight navy palette (#18202F / #1C2541) and spawns
 * 7 bright rounded study cards that smoothly trail the cursor across the card.
 */
/** Hidden for now: set to true to show the banner again on both dashboards. */
export const SHOW_ACE_BANNER = false;

export function AceSpotlightBanner({ courseName }: AceSpotlightBannerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const lastSpawnRef = useRef<{ x: number; y: number } | null>(null);
  const nextIdRef = useRef(0);
  const imageIndexRef = useRef(0);

  const [trail, setTrail] = useState<TrailItem[]>([]);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());

  // Periodically prune expired trail items only while trail entries exist.
  useEffect(() => {
    if (trail.length === 0) return;

    const timer = window.setInterval(() => {
      const currentTime = Date.now();
      setNow(currentTime);
      setTrail((prev) => {
        const next = prev.filter((item) => currentTime - item.createdAt < ITEM_LIFETIME_MS);
        return next.length === prev.length ? prev : next;
      });
    }, 55);

    return () => window.clearInterval(timer);
  }, [trail.length]);

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "touch") return;
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    setPointerPos({ x, y });

    const last = lastSpawnRef.current;
    if (last) {
      const dx = x - last.x;
      const dy = y - last.y;
      if (Math.hypot(dx, dy) < MIN_SPAWN_DISTANCE_PX) {
        return;
      }
    }

    const currentTime = Date.now();
    lastSpawnRef.current = { x, y };

    const src = TRAIL_IMAGES[imageIndexRef.current % TRAIL_IMAGES.length];
    const id = nextIdRef.current++;
    const tiltAngles = [-4, 2.5, -2, 4.5, -3.5, 1.5, -1];
    const rotation = tiltAngles[imageIndexRef.current % tiltAngles.length];
    imageIndexRef.current += 1;

    setNow(currentTime);
    setTrail((prev) => {
      const alive = prev.filter((item) => currentTime - item.createdAt < ITEM_LIFETIME_MS);
      const next = [...alive, { id, x, y, src, rotation, createdAt: currentTime }];
      return next.slice(-MAX_TRAIL_ITEMS);
    });
  };

  const handlePointerLeave = () => {
    lastSpawnRef.current = null;
    setPointerPos(null);
  };

  const subject = formatHeadlineSubject(courseName);

  return (
    <section
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-label={`Ace ${subject} with SkillSphere`}
      className="relative overflow-hidden rounded-3xl border border-navy-700/80 bg-gradient-to-br from-navy-900 via-accent-400 to-accent-700 px-6 py-20 text-center shadow-card select-none sm:py-24 lg:py-28"
    >
      {/* Subtle radial dot-matrix texture behind the center headline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          backgroundImage: "radial-gradient(rgba(255, 255, 255, 0.24) 1px, transparent 1px)",
          backgroundSize: "18px 18px",
          maskImage: "radial-gradient(ellipse 60% 74% at 50% 50%, black 22%, transparent 84%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 60% 74% at 50% 50%, black 22%, transparent 84%)",
        }}
      />

      {/* Soft royal-indigo cursor spotlight matching theme */}
      {pointerPos && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            background: `radial-gradient(320px circle at ${pointerPos.x}px ${pointerPos.y}px, rgba(84, 104, 212, 0.26), transparent 72%)`,
          }}
        />
      )}

      {/* Interactive 7-card hover trail */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
        {trail.map((item, idx) => {
          const ageRatio = Math.min(1, Math.max(0, (now - item.createdAt) / ITEM_LIFETIME_MS));
          const orderWeight = (idx + 1) / trail.length;
          // Keep the newest cards fully vivid and smoothly fade the trailing tail
          const opacity = Math.max(
            0,
            Math.min(1, (1 - Math.pow(ageRatio, 1.5)) * (0.48 + 0.52 * orderWeight)),
          );
          const scale = 0.92 + 0.08 * (1 - ageRatio);

          return (
            <div
              key={item.id}
              className="absolute top-0 left-0 h-36 w-28 overflow-hidden rounded-xl border border-white/30 bg-navy-800 shadow-[0_14px_34px_rgba(8,12,24,0.65)] ring-1 ring-white/15 transition-transform duration-150 ease-out sm:h-44 sm:w-32 lg:h-48 lg:w-36"
              style={{
                opacity,
                transform: `translate3d(${item.x}px, ${item.y}px, 0) translate(-50%, -50%) rotate(${item.rotation}deg) scale(${scale})`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={withBase(item.src)}
                alt=""
                draggable={false}
                className="h-full w-full object-cover"
              />
            </div>
          );
        })}
      </div>

      {/* Centered hero display text */}
      <div className="pointer-events-none relative z-20 mx-auto max-w-3xl">
        <h2 className="text-3xl font-semibold tracking-tight text-white [text-shadow:0_2px_20px_rgba(10,15,26,0.7)] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.1]">
          <span>Ace {subject} with</span>
          <span className="mt-1 block">SkillSphere</span>
        </h2>
      </div>
    </section>
  );
}
