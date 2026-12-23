import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const defaultAllowedHosts = ["localhost", "127.0.0.1"];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "DEV_");
  const allowedHosts =
    env.DEV_ALLOWED_HOSTS === "*"
      ? true
      : env.DEV_ALLOWED_HOSTS
        ? env.DEV_ALLOWED_HOSTS.split(",")
            .map((host) => host.trim())
            .filter(Boolean)
        : defaultAllowedHosts;

  return {
    plugins: [react()],
    build: {
      outDir: "../webapp/static",
      emptyOutDir: true,
    },
    // The dev server proxies /api to the backend, so no CORS setup is needed.
    server: {
      proxy: { "/api": "http://127.0.0.1:8000" },
      allowedHosts,
    },
  };
});
