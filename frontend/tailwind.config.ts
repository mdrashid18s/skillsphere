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
         * NAVY + GOLD PREMIUM THEME
         *   #18202F  midnight navy → buttons, headings, text, active states (primary 700+)
         *   #C9A24D  warm gold     → used sparingly: buttons on dark, eyebrows, highlights (accent 400)
         *   primary 50–300         → cool navy tints for light fills, borders, active states
         *   #F7F8FA  cool white    → page background (surface)
         * Gold is the accent only; large light areas stay white / cool grey so nothing looks muddy.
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
        // "Review later" in the test: light pink (`violet` below is remapped to navy).
        review: {
          50: "#FDF2F8",
          100: "#FCE7F3",
          200: "#FBCFE8",
          300: "#F9A8D4",
          400: "#F472B6",
          600: "#DB2777",
          700: "#9D174D",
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
        accent: {
          50: "#FBF8F1",
          100: "#F5ECD7",
          200: "#EBD9AE",
          300: "#DDBF7A",
          400: "#C9A24D",
          500: "#B38B38",
          600: "#8F6E2B",
          700: "#6E5421",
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
        success: { 50: "#ecfdf5", 500: "#10b981", 600: "#059669", 700: "#047857" },
        warning: { 50: "#fffbeb", 300: "#fcd34d", 500: "#f59e0b", 600: "#d97706", 700: "#b45309" },
        danger: { 50: "#fef2f2", 300: "#fca5a5", 500: "#ef4444", 600: "#dc2626", 700: "#b91c1c" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-sans)", "ui-sans-serif", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(24,32,47,0.04), 0 1px 3px rgba(24,32,47,0.06)",
        soft: "0 4px 24px -6px rgba(24,32,47,0.08)",
        lift: "0 12px 40px -12px rgba(24,32,47,0.22)",
        glow: "0 0 0 4px rgba(24,32,47,0.12)",
      },
      spacing: { 4.5: "1.125rem" },
      borderRadius: { xl: "0.875rem", "2xl": "1.125rem", "3xl": "1.5rem" },
      backgroundImage: {
        "brand-gradient": "linear-gradient(135deg, #18202F 0%, #18202F 55%, #C9A24D 120%)",
        "grid-faint":
          "linear-gradient(to right, rgba(24,32,47,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(24,32,47,0.05) 1px, transparent 1px)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } },
      },
      animation: {
        shimmer: "shimmer 1.6s infinite",
        float: "float 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
