// The picture Discord shows under a link to one badge: docs/site/badge/<badge>-<level>.png, 1200 x 630.
// Run it when a badge, a level or a name in src/badges.ts changes, then `npm run help`, and commit both:
//   node scripts/badge-cards.mjs        (needs Playwright's Chromium, which the app's click-through tests use)
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { EVERY, LEVELS, cardFile, badgeLine, medal } from "../src/badges.ts";

const HERE = dirname(fileURLToPath(import.meta.url)), SITE = resolve(HERE, "../help-site"), OUT = resolve(HERE, "../../docs/site/badge");
const { chromium } = createRequire(resolve(HERE, "../../app/package.json"))("@playwright/test");
const read = (f) => readFileSync(join(SITE, "img/pirate", f));
const icon = (f) => (f.endsWith(".png") ? `data:image/png;base64,${read(f).toString("base64")}` : read(f).toString("utf8"));
const uri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const css = `@font-face{font-family:B;src:url(data:font/woff2;base64,${readFileSync(join(SITE, "fonts/bree-serif.woff2")).toString("base64")})}
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:#1b3d4f;border-bottom:14px solid #d1b82a;display:flex;align-items:center;gap:64px;padding:0 80px;font-family:B;color:#e6ecee;position:relative}
.m{width:400px;flex:none}h1{font:400 84px/1.05 B;color:#fff262}p{font:400 42px/1.3 B;margin-top:22px}.b{position:absolute;right:40px;top:30px;display:flex;gap:16px;align-items:center;font-size:38px}.b img{width:70px}`;
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const { badge, level, step } of EVERY) {
  const one = badge.steps.length === 1, line = badgeLine(badge, step), said = one ? line : `${LEVELS[level][0].toUpperCase()}${LEVELS[level].slice(1)}: ${line}`;
  await page.setContent(`<style>${css}</style><img class="m" src="${uri(medal(badge, level, icon(badge.icon)))}"><div><h1>${badge.name}</h1><p>${said}</p></div><div class="b"><img src="${uri(icon("calm.svg"))}">Barnacle</div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(OUT, cardFile(badge, level)) });
}
await browser.close();
console.log(`${EVERY.length} pictures in docs/site/badge/`);
