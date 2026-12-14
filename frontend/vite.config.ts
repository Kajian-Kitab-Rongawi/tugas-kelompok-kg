import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "../webapp/static",
    emptyOutDir: true,
  },
  // The dev server proxies /api to the backend, so no CORS setup is needed.
  server: {
    proxy: { "/api": "http://127.0.0.1:8000" },
  },
});
