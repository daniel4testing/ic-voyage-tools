// Puts the built pages (app/dist) in one file: a small fix for the version of the app that's in tauri.conf.json.
// The "Build app" workflow runs this for the channel "fix", signs the file and adds it to that version's release.
// Usage: node scripts/pack-fix.mjs <number> <github|store> <out file> [pages folder] [version]
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [n, edition, out, dir = "dist", version = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).version] = process.argv.slice(2);
if (!/^[1-9]\d*$/.test(n ?? "") || !["github", "store"].includes(edition) || !out) throw new Error("Usage: pack-fix.mjs <number> <github|store> <out file> [pages folder] [version]");
// The picture reader's files are 7 MB and never change with a fix: the app keeps using its own
const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name).slice(join(dir, "/").length).replaceAll("\\", "/")).filter((f) => !f.startsWith("ocr/")).sort();
const data = files.map((f) => readFileSync(join(dir, f)));
const head = JSON.stringify({ app: version, edition, n: Number(n), files: files.map((f, i) => [f, data[i].length]) });
writeFileSync(out, Buffer.concat([Buffer.from(`BARNACLE FIX 1\n${head}\n`), ...data]));
console.log(`${out}: fix ${n} for ${version} (${edition}), ${files.length} files`);
