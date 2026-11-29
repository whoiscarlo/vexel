import tailwindcss from "@tailwindcss/vite";
import solid from "vite-plugin-solid";
import { defineConfig } from "vitest/config";

// npm run dev: the page on Vite, the API on the Go server (scripts/server.sh).
export default defineConfig({
  plugins: [solid(), tailwindcss()],
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8080",
    },
  },
  // The tests cover pure helpers, so no browser stand-in is needed.
  test: {
    environment: "node",
  },
});
