import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

// Tauri expects a fixed port in development and builds into ../dist.
// Two pages: the main window and the enemy window used by the Split damage layout.
export default defineConfig({
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: {
    target: ["chrome105", "safari16"],
    outDir: "dist",
    rollupOptions: { input: { main: resolve(__dirname, "index.html"), enemy: resolve(__dirname, "enemy.html") } },
  },
  // Unit tests only; the click-through tests in e2e/ run with Playwright (npm run e2e).
  test: { include: ["test/**/*.test.ts"] },
});
