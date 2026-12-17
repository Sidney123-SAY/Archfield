import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// L'application est servie sous /v1/ par le serveur Archfield (npm start), et par Vite pendant le développement.
// En développement, Vite transmet /api au serveur Archfield (npm run dev à la racine, port 3000).
export default defineConfig({
  base: "/v1/",
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { "/api": { target: `http://localhost:${process.env.API_PORT || 3000}` } }
  },
  build: { outDir: "dist", sourcemap: false, chunkSizeWarningLimit: 900 }
});
