// The sea charts of barnacle.here/market, from YPPedia's ocean maps (Template:Map:<Ocean>_Ocean): where each island lies goes to
// src/market-maps.ts, and the sailing lanes become docs/site/market/<ocean>.svg. Run it again only when an ocean gets new islands:
//   node scripts/market-maps.mjs <folder with Emerald.html, Meridian.html, Cerulean.html and Obsidian.html>, then npm run help.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const HERE = new URL("..", import.meta.url).pathname, from = process.argv[2];
const PIECE = /<div style="position:absolute;left:(-?\d+)px;top:(-?\d+)px;z-index:(\d+)">([\s\S]*?)(?=<div style="position:absolute;left:-?\d+px;top:-?\d+px;z-index:\d+">|$)/g;
const maps = {};
for (const ocean of ["Cerulean", "Emerald", "Meridian", "Obsidian"]) {
  const lanes = [], isles = {};
  for (const [, l, t, z, inside] of readFileSync(join(from, `${ocean}.html`), "utf8").matchAll(PIECE)) {
    const x = +l, y = +t, kind = /File:Map_([ASBTWV])\.gif/.exec(inside)?.[1];
    if (kind) lanes.push("AB".includes(kind) ? `M${x} ${y}l24 24` : "ST".includes(kind) ? `M${x} ${y + 24}l24-24` : `M${x} ${y}h48`);
    const name = z === "4" && />([^<>]+)<\/a><\/b>/.exec(inside)?.[1].replace(/&#39;/g, "'");
    if (name) isles[name] = [x, y];
  }
  const xs = Object.values(isles).map((i) => i[0]), ys = Object.values(isles).map((i) => i[1]), x0 = Math.min(...xs) - 90, y0 = Math.min(...ys) - 70;
  const box = [x0, y0, Math.max(...xs) + 90 - x0, Math.max(...ys) + 70 - y0];
  maps[ocean] = { box, isles };
  writeFileSync(join(HERE, "..", "docs", "site", "market", `${ocean.toLowerCase()}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(" ")}"><path d="${lanes.join("")}" fill="none" stroke="#2b5468" stroke-width="${Math.round(box[2] / 500) + 1}" stroke-dasharray="10 14"/></svg>\n`);
}
writeFileSync(join(HERE, "src", "market-maps.ts"), `// Made by scripts/market-maps.mjs from YPPedia's ocean maps: each ocean's frame (x, y, width, height) and where its islands lie.
import type { Ocean } from "./names";

export const MAPS: Record<Ocean, { box: [number, number, number, number]; isles: Record<string, [x: number, y: number]> }> = {
${Object.entries(maps).map(([o, m]) => `  ${o}: { box: [${m.box.join(", ")}], isles: {\n    ${Object.entries(m.isles).map(([n, p]) => `${JSON.stringify(n)}: [${p.join(", ")}]`).join(", ")},\n  } },`).join("\n")}
};
`);
