import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        "ai-heading": "#1f2937",
        "ai-body": "#4b5563",
        "ai-muted": "#6b7280",
        "ai-primary": "#5e5ce6",
        "ai-primary-hover": "#4f4dd4",
        "ai-border": "#e5e7eb",
        "ai-input": "#f3f4f6",
        "ai-icon-bg": "#e5e5ea",
      },
    },
  },
  plugins: [],
};
export default config;
