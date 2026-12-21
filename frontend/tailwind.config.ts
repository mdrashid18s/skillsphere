import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./contexts/**/*.{ts,tsx}",
  ],
  theme: {
    container: { center: true, padding: "1rem", screens: { "2xl": "1200px" } },
    extend: {
      colors: {
        /*
         * NAVY THEME
         *   #18202F  midnight navy → headings, text, dark surfaces (primary 700+)
         *   #1C2541  navy blue     → buttons, highlights, active states (accent 400)
         *   #3E55C8  royal indigo  → links, highlights, data, focus (royal 600)
         *   primary 50–300         → cool navy tints for light fills, borders, active states
         *   #F7F8FA  cool white    → page background (surface)
         */
        primary: {
          50: "#F4F6FA",
          100: "#E8ECF3",
          200: "#D3DAE6",
          300: "#AEB9CB",
          400: "#5b6679",
          500: "#3a4458",
          600: "#252e40",
          700: "#18202F",
          800: "#121826",
          900: "#0d121c",
          950: "#080b12",
        },
        // "Review later" in the test: light grey (`violet` below is remapped to navy).
        review: {
          50: "#F8FAFC",
          100: "#F1F5F9",
          200: "#E2E8F0",
          300: "#CBD5E1",
          400: "#94A3B8",
          600: "#475569",
          700: "#334155",
        },
        violet: {
          50: "#F4F6FA",
          100: "#E8ECF3",
          200: "#D3DAE6",
          300: "#AEB9CB",
          400: "#5b6679",
          500: "#3a4458",
          600: "#252e40",
          700: "#18202F",
          800: "#121826",
          900: "#0d121c",
        },
        // Theme navy #1C2541 (no gold anywhere): 300 reads on dark backgrounds, 400+ carries white text.
        accent: {
          50: "#F2F4F8",
          100: "#E3E7F1",
          200: "#C9D0E2",
          300: "#AEB8D3",
          400: "#1C2541",
          500: "#182039",
          600: "#141B31",
          700: "#111829",
          800: "#0E1422",
          900: "#0A0F1A",
        },
        /*
         * Royal indigo: the secondary colour. Links, highlights, data (progress, charts), focus rings
         * and the active sidebar marker, so the dark brand navy is kept for fills and headings.
         * 600 = 6.3:1 on white (text), 500 = 4.6:1.
         */
        royal: {
          50: "#F3F5FD",
          100: "#E5E9FA",
          200: "#CBD3F4",
          300: "#A6B2EB",
          400: "#7A8AE0",
          500: "#5468D4",
          600: "#3E55C8",
          700: "#3243A3",
          800: "#2A3883",
          900: "#232E66",
        },
        // Text & neutrals on the theme hue. navy-900 = #18202F → every heading and dark text uses the theme colour.
        navy: {
          50: "#f5f6f9",
          100: "#e8ebf1",
          200: "#cfd5df",
          300: "#aab3c3",
          400: "#7d889d",
          500: "#5b6679",
          600: "#465165",
          700: "#353f52",
          800: "#252e40",
          900: "#18202F",
          950: "#0e131c",
        },
        surface: "#F7F8FA",
        /*
         * Semantic colours. Each has a meaning; nothing else uses them.
         *   success (emerald) → done, verified, correct, completed tests, plans that are active
         *   info (blue)       → statistics, analytics, copy/links to data
         *   iris (violet)     → sharing, invitations, bonus/extra items
         *   warning (amber)   → attention, unread notifications
         *   gold              → rewards and achievements only (skill score, crown, trophy)
         *   danger (red)      → errors, destructive actions
         * Streaks use Tailwind's default orange. The same values exist as CSS variables in globals.css.
         */
        success: { 50: "#ECFDF5", 100: "#D1FAE5", 200: "#A7F3D0", 300: "#6EE7B7", 400: "#34D399", 500: "#10B981", 600: "#059669", 700: "#047857", 800: "#065F46", 900: "#064E3B" },
        info: { 50: "#F0F6FF", 100: "#DCEAFD", 200: "#BAD5FA", 300: "#8DB8F5", 400: "#5B95EC", 500: "#3A78DD", 600: "#2B62C4", 700: "#244F9E", 800: "#21437F", 900: "#1E3966" },
        iris: { 50: "#F6F4FE", 100: "#EDE9FC", 200: "#DCD4F8", 300: "#C0B2F1", 400: "#9F89E6", 500: "#8167D8", 600: "#6B4FC8", 700: "#5A40AA", 800: "#4A3689", 900: "#3D2E6E" },
        gold: { 50: "#FDF9EE", 100: "#FAF0D2", 200: "#F3DEA2", 300: "#E9C46A", 400: "#DDAA3E", 500: "#C9922A", 600: "#A97620", 700: "#865B1C", 800: "#6E4A1C", 900: "#5C3E1B" },
        warning: { 50: "#FFFBEB", 100: "#FEF3C7", 200: "#FDE68A", 300: "#FCD34D", 500: "#F59E0B", 600: "#D97706", 700: "#B45309", 800: "#92400E" },
        danger: { 50: "#FEF2F2", 100: "#FEE2E2", 200: "#FECACA", 300: "#FCA5A5", 500: "#EF4444", 600: "#DC2626", 700: "#B91C1C", 800: "#991B1B" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        // One typeface everywhere (Inter): headings and numbers use the same font as the text.
        display: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16,24,40,0.04), 0 1px 3px -1px rgba(16,24,40,0.05)",
        soft: "0 8px 24px -8px rgba(16,24,40,0.12), 0 2px 6px -2px rgba(16,24,40,0.05)",
        lift: "0 12px 40px -12px rgba(24,32,47,0.22)",
        glow: "0 0 0 4px rgba(24,32,47,0.12)",
      },
      spacing: { 4.5: "1.125rem" },
      // Restrained radii: 8 (controls) · 12 (tiles, buttons) · 16 (cards) · 20 (large panels).
      borderRadius: { xl: "0.75rem", "2xl": "1rem", "3xl": "1.25rem" },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #18202F 0%, #18202F 55%, #1C2541 120%)",
        "grid-faint":
          "linear-gradient(to right, rgba(24,32,47,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(24,32,47,0.05) 1px, transparent 1px)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } },
        // Loaders appear after a short pause and fade in, so a fast load shows nothing and a slow one doesn't jump.
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
      },
      animation: {
        "fade-in": "fade-in 0.3s ease-out 0.12s both",
        // Whole-page loaders (session check): only if loading takes longer than half a second.
        "fade-in-late": "fade-in 0.3s ease-out 0.5s both",
        shimmer: "shimmer 1.6s infinite",
        float: "float 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
