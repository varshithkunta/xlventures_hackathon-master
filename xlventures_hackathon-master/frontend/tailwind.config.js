/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          darkBg: "#090d16",
          darkCard: "#0f1524",
          accentBlue: "#3b82f6",
          accentGreen: "#10b981",
          accentAmber: "#f59e0b",
          accentIndigo: "#6366f1",
          accentPurple: "#8b5cf6",
          accentRose: "#ef4444",
        }
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Outfit"', 'sans-serif'],
        display: ['"Outfit"', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
