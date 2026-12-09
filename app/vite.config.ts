import { defineConfig } from "vite";

// Tauri expects a fixed port in development and builds into ../dist.
export default defineConfig({
  clearScreen: false,
  server: { port: 1420, strictPort: true },
  build: { target: "chrome105", outDir: "dist" },
});
