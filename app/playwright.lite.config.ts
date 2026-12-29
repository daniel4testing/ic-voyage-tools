import { defineConfig } from "@playwright/test";

// Click-through tests of Barnacle Lite, barnacle.here/try, in a real browser with its real file reading: npm run e2e:lite
export default defineConfig({
  testDir: "e2e-lite",
  timeout: 60_000,
  fullyParallel: true,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: { baseURL: "http://localhost:4174", viewport: { width: 1200, height: 860 }, permissions: ["clipboard-read", "clipboard-write"],
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {} },
  webServer: { command: "node e2e-lite/serve.mjs", url: "http://localhost:4174/try", reuseExistingServer: !process.env.CI },
});
