import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // Relative, so one build works both at a domain root (Vercel, Netlify)
  // and under a project path (github.io/Repo-Time-Machine/).
  base: "./",
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8787",
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    // preview.proxy otherwise inherits server.proxy, which would forward /api
    // to a locally running service — making `npm run preview` look live and
    // hiding the fact that a real static deploy has no backend at all.
    proxy: {},
  },
});
