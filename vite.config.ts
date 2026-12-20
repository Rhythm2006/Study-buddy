import { defineConfig } from "vite";

// The room server (Cloudflare Worker + Durable Objects) runs under `wrangler dev`
// on :8787. Vite proxies /parties there (including WebSocket upgrades) so the
// client can always connect to its own origin in dev and in production.
const partyProxy = {
  "/parties": {
    target: "http://localhost:8787",
    ws: true,
    changeOrigin: true,
  },
  // bookshelf API (uploads, ratings, notes, PDF downloads) lives in the Worker too
  "/api": {
    target: "http://localhost:8787",
    changeOrigin: true,
  },
};

export default defineConfig({
  server: { port: 5173, host: true, proxy: partyProxy },
  preview: { port: 4173, proxy: partyProxy },
  build: { target: "es2022" },
});
