/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F6F2EA",
        card: "#FFFDF8",
        ink: "#15140F",
        graphite: "#4E4A40",
        muted: "#8A8377",
        rule: "#DED6C6",
        halo: "#EBE4D5",
        ember: "#B4451F",
        pine: "#2E4A3B",
        wheat: "#C9A227",
      },
      fontFamily: {
        display: ['"Fraunces"', "Georgia", "serif"],
        sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "monospace"],
      },
      letterSpacing: {
        tightest: "-0.045em",
      },
    },
  },
  plugins: [],
};
