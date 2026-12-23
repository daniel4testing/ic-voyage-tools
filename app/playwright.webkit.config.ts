import base from "./playwright.config";

// The Mac app runs in Safari's engine: the tests about fitting narrow windows, and the Mac's own, in that engine.
// The page is told it's on Windows except in mac.spec.ts, so that the same layouts are measured.
export default {
  ...base,
  reporter: "list" as const,
  testMatch: /(mac|narrow-280|narrow-text|design-96|greedy-posts|header-lists|split-align|damage-fit|damage-symmetry|tab-labels)\.spec\.ts$/,
  use: { ...base.use, browserName: "webkit" as const, userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15" },
};
