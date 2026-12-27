import { defineConfig } from "@playwright/test";
import { SHOPPES } from "./edition.mjs";

// Click-through tests of the app's interface, with the native side (chat log, game windows,
// server) replaced by e2e/fake-native.ts. Run with: npm run e2e
export default defineConfig({
  testDir: "e2e",
  // Barnacle for Business isn't in a 1.x version: its tests run from 2.0 (or with VITE_SHOPPES=1, for the build and the tests)
  testIgnore: SHOPPES ? [] : ["**/business.spec.ts", "**/ledger.spec.ts", "**/shoppe-*.spec.ts", "**/phone.spec.ts", "**/tips.spec.ts"],
  timeout: 60_000,
  fullyParallel: true,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 360, height: 800 },
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: {
    command: "npx vite preview --port 4173 --strictPort --host 127.0.0.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
  },
});
