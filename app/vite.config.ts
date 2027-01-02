import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vitest/config";

// The picture reader's own files (src/booty-read.ts), copied out of node_modules so the app never downloads them.
// Tesseract is Apache-2.0 and its English data MIT; the licence travels with them.
const OCR: Record<string, string> = {
  "worker.js": "tesseract.js/dist/worker.min.js",
  "core.js": "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "eng.traineddata.gz": "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  "LICENSE.txt": "tesseract.js-core/LICENSE",
};
const ocrFile = (name: string) => readFileSync(resolve(__dirname, "node_modules", OCR[name]));
const ocrFiles: Plugin = {
  name: "ocr-files",
  generateBundle() { for (const name of Object.keys(OCR)) this.emitFile({ type: "asset", fileName: `ocr/${name}`, source: ocrFile(name) }); },
  configureServer(server) {
    server.middlewares.use("/ocr/", (req, res, next) => {
      const name = (req.url ?? "").slice(1);
      if (!Object.hasOwn(OCR, name)) return next();
      if (name.endsWith(".js")) res.setHeader("Content-Type", "text/javascript");
      res.end(ocrFile(name));
    });
  },
};

// Tauri expects a fixed port in development and builds into ../dist.
// Six pages: the main window, the enemy window used by the Split damage layout, the full history window, Barnacle for Business, My page and Barney's pop-up over the game.
export default defineConfig({
  plugins: [ocrFiles],
  clearScreen: false,
  server: { port: 1420, strictPort: true, fs: { allow: [__dirname, resolve(__dirname, "../worker"), resolve(__dirname, "../docs")] } },
  build: {
    target: "chrome105",
    outDir: "dist",
    rollupOptions: { input: { main: resolve(__dirname, "index.html"), enemy: resolve(__dirname, "enemy.html"), history: resolve(__dirname, "history.html"), business: resolve(__dirname, "business.html"), mypage: resolve(__dirname, "mypage.html"), tip: resolve(__dirname, "tip.html") } },
  },
  // Unit tests only; the click-through tests in e2e/ run with Playwright (npm run e2e).
  test: { include: ["test/**/*.test.ts"] },
});
