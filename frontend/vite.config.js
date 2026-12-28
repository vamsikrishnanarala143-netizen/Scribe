import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const { VITE_API_URL } = loadEnv(mode, process.cwd());
  const apiUrl = VITE_API_URL?.trim().replace(/\/+$/, "") || "http://localhost:8000";
  const url = new URL(apiUrl);
  if (!["https:", "http:"].includes(url.protocol) || url.origin !== apiUrl) {
    throw new Error("Set VITE_API_URL to the API origin without a path, query or credentials.");
  }
  if (process.env.VERCEL && url.protocol !== "https:") {
    throw new Error("Set VITE_API_URL on Vercel to the public Railway HTTPS origin.");
  }
  return {
    plugins: [react()],
    define: { "import.meta.env.VITE_API_URL": JSON.stringify(apiUrl) },
  };
});
