"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, X } from "lucide-react";
import { cn } from "@/utils/cn";
import { withBase } from "@/utils/paths";

export interface CompanionCharacter {
  id: string;
  name: string;
  gender: "male" | "female";
  title: string;
  styleTag: string;
  image: string;
  mirror?: boolean;
}

export const COMPANIONS: CompanionCharacter[] = [
  // 10 Boys
  {
    id: "male-1",
    name: "Aarav",
    gender: "male",
    title: "Focus & Ranker",
    styleTag: "Mustard Hoodie & Joggers · Headphones",
    image: "/characters/male-1.png",
  },
  {
    id: "male-2",
    name: "Kabir",
    gender: "male",
    title: "Varsity & Stylus Pro",
    styleTag: "Varsity Bomber Jacket · Stylus",
    image: "/characters/male-2.png",
  },
  {
    id: "male-3",
    name: "Reyansh",
    gender: "male",
    title: "Urban Explorer",
    styleTag: "Olive Utility Overshirt & Cargo",
    image: "/characters/male-3.png",
  },
  {
    id: "male-4",
    name: "Dev",
    gender: "male",
    title: "Modern Prep",
    styleTag: "Charcoal Blazer & Hoodie",
    image: "/characters/male-4.png",
  },
  {
    id: "male-5",
    name: "Vihaan",
    gender: "male",
    title: "High Energy Achiever",
    styleTag: "Streetwear Hoodie & Joggers",
    image: "/characters/male-5.png",
    mirror: true,
  },
  {
    id: "male-6",
    name: "Rohan",
    gender: "male",
    title: "Campus Trendsetter",
    styleTag: "Denim Jacket & Relaxed Chinos",
    image: "/characters/male-6.png",
  },
  {
    id: "male-7",
    name: "Arjun",
    gender: "male",
    title: "Competitive Go-Getter",
    styleTag: "Letterman Jacket & Raw Denim",
    image: "/characters/male-7.png",
    mirror: true,
  },
  {
    id: "male-8",
    name: "Ishan",
    gender: "male",
    title: "Analytical Thinker",
    styleTag: "Trench Style Layer & Specs",
    image: "/characters/male-8.png",
  },
  {
    id: "male-9",
    name: "Samar",
    gender: "male",
    title: "Street Smart Learner",
    styleTag: "Puffer Vest & Cargo Pants",
    image: "/characters/male-9.png",
  },
  {
    id: "male-10",
    name: "Neil",
    gender: "male",
    title: "Champion Mindset",
    styleTag: "Athletic Windbreaker & Track",
    image: "/characters/male-10.png",
    mirror: true,
  },

  // 10 Girls
  {
    id: "female-1",
    name: "Ananya",
    gender: "female",
    title: "Concept Master",
    styleTag: "Cropped Denim Jacket · Notebook",
    image: "/characters/female-1.png",
  },
  {
    id: "female-2",
    name: "Riya",
    gender: "female",
    title: "Top Ranker",
    styleTag: "Mustard & Navy Hoodie · Tablet",
    image: "/characters/female-2.png",
  },
  {
    id: "female-3",
    name: "Meera",
    gender: "female",
    title: "Smart Planner",
    styleTag: "Lavender Cardigan & Wide-Leg Jeans",
    image: "/characters/female-3.png",
  },
  {
    id: "female-4",
    name: "Tara",
    gender: "female",
    title: "Sharp Strategist",
    styleTag: "Tailored Blazer & Wireframe Glasses",
    image: "/characters/female-4.png",
    mirror: true,
  },
  {
    id: "female-5",
    name: "Zara",
    gender: "female",
    title: "Active Spirit",
    styleTag: "Coral Track Jacket & Headphones",
    image: "/characters/female-5.png",
  },
  {
    id: "female-6",
    name: "Diya",
    gender: "female",
    title: "Cheerful Guide",
    styleTag: "Cream Cable-Knit & Denim",
    image: "/characters/female-6.png",
    mirror: true,
  },
  {
    id: "female-7",
    name: "Aisha",
    gender: "female",
    title: "Style & Substance",
    styleTag: "Olive Bomber & Cargo Trousers",
    image: "/characters/female-7.png",
  },
  {
    id: "female-8",
    name: "Kriti",
    gender: "female",
    title: "Positive Vibe",
    styleTag: "Turquoise Oversized Hoodie",
    image: "/characters/female-8.png",
  },
  {
    id: "female-9",
    name: "Sanjana",
    gender: "female",
    title: "Academic Pro",
    styleTag: "Knitted Vest & Crisp Shirt",
    image: "/characters/female-9.png",
    mirror: true,
  },
  {
    id: "female-10",
    name: "Priya",
    gender: "female",
    title: "Confident Achiever",
    styleTag: "Navy Gold Hoodie & Backpack",
    image: "/characters/female-10.png",
  },
];

const STORAGE_KEY = "ss_student_companion_id";

export function StudentCompanion() {
  const [selectedId, setSelectedId] = useState<string>("male-1");
  const [modalOpen, setModalOpen] = useState(false);
  const [filterGender, setFilterGender] = useState<"all" | "male" | "female">("all");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && COMPANIONS.some((c) => c.id === saved)) {
        setSelectedId(saved);
      }
    } catch {
      // ignore
    }
  }, []);

  const companion = COMPANIONS.find((c) => c.id === selectedId) ?? COMPANIONS[0];

  const handleSelect = (id: string) => {
    setSelectedId(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // ignore
    }
    setModalOpen(false);
  };

  const filtered = COMPANIONS.filter((c) => filterGender === "all" || c.gender === filterGender);

  if (!mounted) {
    return <div className="h-44 w-28" />;
  }

  return (
    <>
      {/* Character standing with NO card, NO frame, NO name tag on cloth */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setModalOpen(true)}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setModalOpen(true)}
        title="Click to change character"
        className="group relative flex cursor-pointer select-none items-end justify-center outline-none"
      >
        <div className="relative flex h-[190px] w-[125px] items-end justify-center sm:h-[220px] sm:w-[145px]">
          {/* Character standing full body as a transparent PNG */}
          <img
            src={withBase(companion.image)}
            alt={companion.name}
            className={cn(
              "h-full w-full object-contain object-bottom drop-shadow-[0_10px_16px_rgba(0,0,0,0.6)] transition-transform duration-200 group-hover:scale-105",
              companion.mirror && "-scale-x-100"
            )}
          />

          {/* Subtle change indicator on hover */}
          <span className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 rounded-full border border-white/20 bg-navy-950/90 px-2 py-0.5 text-[9px] font-semibold text-white/90 opacity-0 shadow-sm transition group-hover:opacity-100 backdrop-blur-xs whitespace-nowrap">
            Change
          </span>
        </div>
      </div>

      {/* Character Switcher Modal */}
      <AnimatePresence>
        {modalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="absolute inset-0 bg-navy-950/85 backdrop-blur-md"
            />

            {/* Dialog Panel */}
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              className="relative max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-3xl border border-navy-700 bg-navy-900 text-white shadow-2xl"
            >
              {/* Modal Header */}
              <div className="sticky top-0 z-20 flex items-start justify-between border-b border-white/10 bg-navy-900/95 p-5 backdrop-blur-md sm:p-6">
                <div>
                  <h2 className="font-display text-xl font-bold sm:text-2xl">
                    Choose Character
                  </h2>
                  <p className="mt-1 text-xs text-navy-300 sm:text-sm">
                    Select from 10 Boys &amp; 10 Girls in different modern styles and poses.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl p-2 text-navy-400 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Gender Filter Tabs */}
              <div className="px-5 pt-4 sm:px-6">
                <div className="flex items-center gap-2 rounded-2xl bg-white/[0.06] p-1.5">
                  {(
                    [
                      { key: "all", label: `All (${COMPANIONS.length})` },
                      { key: "male", label: "Boys 👦 (10)" },
                      { key: "female", label: "Girls 👧 (10)" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilterGender(tab.key)}
                      className={cn(
                        "flex-1 rounded-xl py-2 text-xs font-bold transition sm:text-sm",
                        filterGender === tab.key
                          ? "bg-accent-400 text-white shadow-md"
                          : "text-navy-300 hover:text-white"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Character Grid: Full Body Standing Previews */}
              <div className="grid max-h-[55vh] grid-cols-2 gap-3 overflow-y-auto p-5 sm:grid-cols-3 sm:gap-4 sm:p-6 md:grid-cols-4">
                {filtered.map((item) => {
                  const isCurrent = item.id === selectedId;
                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleSelect(item.id)}
                      className={cn(
                        "group relative flex flex-col items-center rounded-2xl border p-3 text-center transition",
                        isCurrent
                          ? "border-accent-400 bg-accent-400/15 ring-2 ring-accent-400/50"
                          : "border-white/10 bg-white/[0.04] hover:border-white/25 hover:bg-white/[0.08]"
                      )}
                    >
                      {/* Active check indicator */}
                      {isCurrent && (
                        <span className="absolute right-2 top-2 z-20 grid h-6 w-6 place-items-center rounded-full bg-accent-400 text-white shadow-md">
                          <Check className="h-4 w-4 stroke-[3]" />
                        </span>
                      )}

                      {/* Full Body Standing Image */}
                      <div className="relative flex h-44 w-full items-end justify-center overflow-hidden rounded-xl bg-navy-950/80 p-1">
                        <img
                          src={withBase(item.image)}
                          alt={item.name}
                          className={cn(
                            "h-full w-full object-contain drop-shadow-md transition-transform duration-200 group-hover:scale-105",
                            item.mirror && "-scale-x-100"
                          )}
                        />
                      </div>

                      {/* Info */}
                      <p className="mt-2 font-display text-sm font-bold text-white">
                        {item.name}
                      </p>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-royal-300">
                        {item.gender === "male" ? "Boy" : "Girl"} · {item.title}
                      </span>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-navy-300">
                        {item.styleTag}
                      </p>
                    </motion.button>
                  );
                })}
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between border-t border-white/10 bg-navy-900/90 p-4 px-6">
                <span className="text-xs text-navy-400">
                  Selected: <b className="text-white">{companion.name}</b> ({companion.gender === "male" ? "Boy" : "Girl"})
                </span>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl bg-accent-400 px-5 py-2 text-xs font-bold text-white shadow transition hover:bg-accent-300"
                >
                  Done
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
