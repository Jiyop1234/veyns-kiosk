/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      // Step 20: the font families come from the CSS variables in index.css (SF Pro, SF Compact, New York, SF Mono, with fallbacks).
      fontFamily: {
        sans: ["var(--font-sans)"],
        display: ["var(--font-display)"],
        compact: ["var(--font-compact)"],
        serif: ["var(--font-serif)"],
        mono: ["var(--font-mono)"]
      },
      colors: {
        // Step 20: surface elevation: base (page), primary (cards, footer), elevated (inputs, controls), overlay (drawers, popovers).
        surface: {
          base: "#03120d",
          primary: "#051813",
          elevated: "#07241c",
          overlay: "#0d2e26"
        },
        veyns: {
          bg: "#071F19",       // Dark Emerald / Obsidian
          surface: "#0B0D0C",  // Charcoal / Deep Forest Surface
          gold: "#D4AF37",     // Antique Gold Accent
          brat: "#8ACE00",     // Vivid / Brat Green CTA Button
          text: "#F5F5F0"      // Ivory / Champagne Text
        }
      }
    }
  },
  plugins: []
}