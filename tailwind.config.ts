import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        cond: ["var(--font-cond)", "var(--font-sans)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      colors: {
        surgical: {
          50: "#EEF3FF",
          100: "#DCE6FE",
          200: "#BCCEFD",
          300: "#8FAFFB",
          400: "#5C86F6",
          500: "#3564E6",
          600: "#2350C6",
          700: "#17368A",
          800: "#102A6E",
          900: "#0B1E52",
          950: "#0A1A3A",
        },
        crimson: {
          500: "#FF4D5E",
          600: "#D7263D",
          700: "#B31B2F",
        },
      },
    },
  },
  plugins: [],
};

export default config;
