// Barney for Discord profiles (1.7): the animated pictures, docs/site/img/discord-barney-*.gif.
// Barney, his Santa hat and the cannon are taken as they are from the app (the locked drawings, docs/BARNEY.md);
// only the sea behind him is added. Discord animates a GIF only when it comes from a web address, so these are
// served by barnacle.here. Coins and tentacles (2.0) and New Year are drawn picture by picture in discord-scenes.mjs.
// Run: node docs/barney/discord-gifs.mjs [names; all of them if none] (needs app/node_modules, Playwright's Chromium, ffmpeg).
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { coins, newyear, tentacles } from "./discord-scenes.mjs";

const ROOT = resolve(import.meta.dirname, "../..");
const { chromium } = createRequire(join(ROOT, "app/package.json"))("@playwright/test");
const html = readFileSync(join(ROOT, "app/index.html"), "utf8");
const inner = (svg) => svg.replace(/<svg[^>]*>|<\/svg>/g, "");
const barney = inner(html.match(/<svg class="barney"[\s\S]*?<\/svg>/)[0]);
const hat = inner(html.match(/<svg class="bn-hat"[\s\S]*?<\/svg>/)[0]);
const cannon = inner(JSON.parse(readFileSync(join(ROOT, "app/src/barney-faces.ts"), "utf8").match(/BARNEY_WAR_CANNON = (".*");/)[1]));

const SEA = '<rect width="100" height="100" fill="#1b3d4f"/><path d="M0 66 Q12 60 25 66 T50 66 T75 66 T100 66 V100 H0Z" fill="#2b5670"/><rect y="68" width="100" height="32" fill="#142f3d"/>';
const PICTURES = {
  calm: `<svg x="12" y="26" width="76" height="60" viewBox="11 35 78 54" overflow="visible">${barney}</svg>`,
  santa: `<svg x="14" y="30" width="72" height="56" viewBox="11 35 78 54" overflow="visible">${barney}${hat}</svg>`,
  cannon: `<svg class="war" x="3" y="20" width="94" height="68" viewBox="2 14 136 84" overflow="visible">${cannon}</svg>`,
};
// The app's own movements (app/src/look.css), timed to loop together every 4.8 s
const CSS = `body{margin:0}svg{display:block}
.bn-eye,.bn-pupil,.bn-fizz,.bn-flash,.bn-smoke{transform-box:fill-box;transform-origin:center!important}
.bn-eye{animation:blink 4.8s infinite}.bn-pupil{animation:look 4.8s infinite}.war .bn-eye,.war .bn-pupil{animation:none}
.bn-hat-tip{transform-box:view-box;transform-origin:68px 37px;animation:swing 2.4s ease-in-out infinite}
.bn-gun{animation:recoil 4.8s infinite}.bn-flash{animation:flash 4.8s infinite}.bn-smoke{animation:smoke 4.8s infinite}.bn-shot{animation:shot 4.8s infinite}.bn-fizz{animation:fizz .4s steps(2) infinite}
@keyframes blink{0%,84%,92%,100%{transform:scaleY(1)}88%{transform:scaleY(.1)}}
@keyframes look{0%,18%,74%,100%{transform:translateX(0)}23%,42%{transform:translateX(1.6px)}48%,68%{transform:translateX(-2.4px)}}
@keyframes swing{0%,100%{transform:rotate(-11deg)}50%{transform:rotate(10deg)}}
@keyframes recoil{0%,57%,75%,100%{transform:translateX(0)}60%{transform:translateX(-4px) rotate(-2deg)}}
@keyframes flash{0%,57%{opacity:0;transform:scale(.2)}60%{opacity:1;transform:scale(1.15)}68%,100%{opacity:0;transform:scale(.8)}}
@keyframes smoke{0%,58%{opacity:0;transform:scale(.3)}66%{opacity:.95;transform:scale(1) translate(2px,-1px)}100%{opacity:0;transform:scale(1.5) translate(8px,-8px)}}
@keyframes shot{0%,58%{opacity:0;transform:translate(0,0)}60%{opacity:1;transform:translate(0,0)}80%{opacity:1;transform:translate(40px,-12px)}81%,100%{opacity:0;transform:translate(40px,-12px)}}
@keyframes fizz{0%{transform:scale(.7)}100%{transform:scale(1.2) rotate(45deg)}}`;

const DRAWN = { coins, tentacles, newyear };
const only = process.argv.slice(2), wanted = [...Object.keys(PICTURES), ...Object.keys(DRAWN)].filter((n) => !only.length || only.includes(n));
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
await Promise.all(wanted.map(async (name) => {
  const draw = DRAWN[name], [FRAMES, STEP] = draw ? [60, 80] : [48, 100]; // 4.8 s either way
  const dir = mkdtempSync(join(tmpdir(), "barney-"));
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
  await page.setContent(`<style>${CSS}</style><div>${draw ? "" : `<svg width="512" height="512" viewBox="0 0 100 100">${SEA}${PICTURES[name]}</svg>`}</div>`);
  for (let i = 0; i < FRAMES; i++) {
    if (draw) await page.evaluate((svg) => { document.querySelector("div").innerHTML = svg; }, draw(i / FRAMES));
    else await page.evaluate((t) => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t; } }, i * STEP);
    await page.screenshot({ path: join(dir, `${String(i).padStart(2, "0")}.png`) });
  }
  execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(1000 / STEP), "-i", join(dir, "%02d.png"),
    "-vf", "split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", "-loop", "0",
    join(ROOT, `docs/site/img/discord-barney-${name}.gif`)]);
  rmSync(dir, { recursive: true });
}));
await browser.close();
