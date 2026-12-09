import { defineConfig } from "vitest/config";

// Served by the platform edge at /admin/. In dev, the admin API goes to the admin service
// (published on 127.0.0.1:3101 by jalat-map-config's docker compose), everything else to the edge.
const edge = process.env.MAP_EDGE_URL ?? "http://localhost:8080";
const admin = process.env.ADMIN_URL ?? "http://127.0.0.1:3101";

export default defineConfig({
  base: "/admin/",
  server: {
    port: 5174,
    proxy: {
      // The edge maps this to the gateway's /health (listed first: Vite matches in order).
      "/admin/v1/health/gateway": { target: edge, rewrite: () => "/healthz/api" },
      "/admin/v1": admin,
      "/tiles": edge,
      "/styles": edge,
      "/fonts": edge,
    },
  },
  build: {
    target: "es2022",
    sourcemap: true,
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        // MapLibre (~1 MB) only loads with the common places page.
        advancedChunks: { groups: [{ name: "maplibre", test: /node_modules[\\/]maplibre-gl/ }] },
      },
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
  },
});
