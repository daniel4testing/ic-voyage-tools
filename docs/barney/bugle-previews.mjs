// The pictures Discord and others show beside a link to an issue of the Barnacle Bugle: one for each front page, 1200 x 630.
// Run it after changing bugle-scenes.mjs: node docs/barney/bugle-previews.mjs, then npm run help in worker/.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SCENES } from "./bugle-scenes.mjs";
const { chromium } = createRequire(new URL("../../app/package.json", import.meta.url))("@playwright/test");
const ROOT = new URL("../../", import.meta.url).pathname, OUT = join(ROOT, "docs/site/bugle");
const font = readFileSync(join(ROOT, "docs/site/fonts/bree-serif.woff2")).toString("base64");
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [id, svg] of Object.entries(SCENES)) {
  const title = { "l-reverse": "The Brigand Bugle", "l-kevin": "The Kevin Bugle" }[id] ?? "The Barnacle Bugle";
  await page.setContent(`<style>@font-face{font-family:B;src:url(data:font/woff2;base64,${font})}body{margin:0;width:1200px;height:630px;background:${id.startsWith("l-") ? "#e8d98a" : "#d7d7be"};color:#022158;font:82px/1 B;text-align:center}h1{font:inherit;margin:0;padding:22px 0 18px}body>svg{display:block;width:1050px;height:504px;margin:0 75px;outline:5px solid #d1b82a}</style><h1>${title}</h1>${svg}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(OUT, `${id}.png`) });
}
await browser.close();
