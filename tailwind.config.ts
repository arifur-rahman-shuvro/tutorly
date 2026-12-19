import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--bg) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        sunken: "rgb(var(--sunken) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        brand: "rgb(var(--brand) / <alpha-value>)",
        accent: "rgb(var(--accent) / <alpha-value>)",
        pink: "rgb(var(--pink) / <alpha-value>)",
        amber: "rgb(var(--amber) / <alpha-value>)",
        sky: "rgb(var(--sky) / <alpha-value>)",
        "brand-ink": "rgb(var(--brand-ink) / <alpha-value>)",
        good: "rgb(var(--good) / <alpha-value>)",
        warn: "rgb(var(--warn) / <alpha-value>)",
        bad: "rgb(var(--bad) / <alpha-value>)",
      },
      fontFamily: {
        serif: ["Noto Sans Bengali Local", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Noto Sans Bengali", "Helvetica Neue", "Arial", "sans-serif"],
        sans: ["Noto Sans Bengali Local", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Noto Sans Bengali", "Helvetica Neue", "Arial", "sans-serif"],
      },
      borderRadius: { xl: "0.75rem", "2xl": "1rem", "3xl": "1.5rem" },
      boxShadow: {
        soft: "0 1px 2px rgb(var(--shadow-rgb) / 0.05), 0 1px 1px rgb(var(--shadow-rgb) / 0.03)",
        pop: "0 12px 32px -12px rgb(var(--shadow-rgb) / 0.28), 0 2px 6px rgb(var(--shadow-rgb) / 0.08)",
        glow: "0 10px 28px -8px rgb(var(--brand) / 0.65)",
      },
    },
  },
  plugins: [],
};

export default config;
