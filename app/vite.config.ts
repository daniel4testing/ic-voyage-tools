import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vitest/config";
import { LITE, SHOPPES, VERSION } from "./edition.mjs"; // Barnacle for Business: only from 2.0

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

// Barnacle Lite (barnacle.here/try) starts with its stand-in for the native side, then runs the same pages
const lite: Plugin = { name: "lite", transformIndexHtml: { order: "pre", handler: (html) => html.replace('src="/src/main.ts"', 'src="/src/lite/start.ts"') } };

// Tauri expects a fixed port in development and builds into ../dist.
// Six pages (four without Barnacle for Business): the main window, the enemy window used by the Split damage layout, the full history window, Barnacle for Business, My page and Barney's pop-up over the game.
export default defineConfig({
  plugins: LITE ? [lite] : [ocrFiles],
  ...(LITE ? { base: "/try/app/", worker: { format: "es" as const } } : {}),
  define: { "import.meta.env.VITE_SHOPPES": JSON.stringify(SHOPPES ? "1" : "0"), "import.meta.env.VITE_LITE": JSON.stringify(LITE ? "1" : "0"), "import.meta.env.VITE_VERSION": JSON.stringify(VERSION) },
  clearScreen: false,
  server: { port: 1420, strictPort: true, fs: { allow: [__dirname, resolve(__dirname, "../worker"), resolve(__dirname, "../docs")] } },
  build: {
    target: "chrome105",
    outDir: LITE ? "dist-lite/try/app" : "dist",
    rollupOptions: { input: LITE ? { main: resolve(__dirname, "index.html"), history: resolve(__dirname, "history.html") } : { main: resolve(__dirname, "index.html"), enemy: resolve(__dirname, "enemy.html"), history: resolve(__dirname, "history.html"), mypage: resolve(__dirname, "mypage.html"), ...(SHOPPES ? { business: resolve(__dirname, "business.html"), tip: resolve(__dirname, "tip.html") } : {}) } },
  },
  // Unit tests only; the click-through tests in e2e/ run with Playwright (npm run e2e).
  test: { include: ["test/**/*.test.ts"] },
});
