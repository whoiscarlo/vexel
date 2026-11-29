import { defineConfig } from "vite";

// npm run dev: the page on Vite, the API on the Go server (scripts/server.sh).
export default defineConfig({
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8080",
    },
  },
});
