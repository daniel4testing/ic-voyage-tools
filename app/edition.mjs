// Barnacle for Business is in 2.0 and later: a 1.x version is built, and tested, without it (src/edition.ts).
// VITE_SHOPPES=1 or 0 overrules the version number, to try the other one.
import { readFileSync } from "node:fs";
const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
export const SHOPPES = (process.env.VITE_SHOPPES ?? (version.startsWith("1.") ? "0" : "1")) === "1";
// Barnacle Lite, the web page: npm run lite (src/lite/)
export const LITE = process.env.VITE_LITE === "1";
export const VERSION = version;
