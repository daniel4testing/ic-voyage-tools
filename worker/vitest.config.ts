import { defineConfig } from "vitest/config";

// Only tests in test/: a stray copy of a test file elsewhere is ignored instead of failing the build.
export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
