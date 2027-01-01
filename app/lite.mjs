// Builds Barnacle Lite (barnacle.here/try) and puts it with the site's pages: npm run lite. Commit worker/help-site/try/app
// with it. Only needed when the page on the web should change, so a release does it: not every change to the app.
import { spawnSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (p) => fileURLToPath(new URL(p, import.meta.url)), to = at("../worker/help-site/try/app");
rmSync(at("dist-lite"), { recursive: true, force: true });
const built = spawnSync("npx", ["vite", "build"], { cwd: at("."), env: { ...process.env, VITE_LITE: "1" }, stdio: "inherit", shell: process.platform === "win32" });
if (built.status) process.exit(built.status);
rmSync(to, { recursive: true, force: true });
cpSync(at("dist-lite/try/app"), to, { recursive: true });
console.log("Barnacle Lite is in worker/help-site/try/app");
