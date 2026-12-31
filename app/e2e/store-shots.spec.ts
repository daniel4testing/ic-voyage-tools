// Store screenshots: the real app with made-up pirates and shoppes, framed with a headline, for docs/store/.
// Off by default; run with STORE_SHOTS=<folder> npx playwright test e2e/store-shots.spec.ts
import { test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { SHOPPES } from "../edition.mjs";
import { MARKET, TAXES } from "./business-seed";
import { PENGYBR, append, fakeNative, tickGunner } from "./fake-native";
import { seedRuns } from "./history-seed";
import { seedShoppes } from "./shoppe-world";

const OUT = process.env.STORE_SHOTS;
test.skip(!OUT, "only when making Store screenshots");
test.use({ viewport: { width: 430, height: 780 }, deviceScaleFactor: 2 });

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const t = (s: number) => { const d = new Date(Date.UTC(2026, 0, 1, 21, 0, s)); return d.toISOString().slice(11, 19); };
let sec = 0;
const line = (text: string) => `[${t(sec += 7)}] ${text}\n`;
const base = { windows: [PENGYBR], signedIn: true, files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } };
/** The picture in its frame: 1366×768 at double resolution, the headline on the left. */
async function shot(page: Page, n: number, title: string, words: string) {
  const app = (await page.screenshot()).toString("base64"), size = page.viewportSize()!;
  const font = readFileSync("../docs/site/fonts/bree-serif.woff2").toString("base64");
  const wide = size.width > 600, w = wide ? 800 : 374;
  const frame = await page.context().browser()!.newPage({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 2 });
  await frame.setContent(`<style>
    @font-face { font-family: Bree; src: url(data:font/woff2;base64,${font}); }
    body { margin: 0; width: 1366px; height: 768px; display: flex; align-items: center; justify-content: space-between; box-sizing: border-box;
      padding: 0 ${wide ? 60 : 120}px 0 ${wide ? 60 : 90}px; background: radial-gradient(circle at 35% 45%, #1d4359, #102735 80%); color: #fff; font-family: Inter, "Segoe UI", sans-serif; }
    .words { width: ${wide ? 390 : 690}px; } b { font: 20px Bree; letter-spacing: 3px; color: #f0d64a; }
    h1 { font: ${wide ? 42 : 50}px/1.12 Bree; margin: 22px 0; } p { font-size: ${wide ? 21 : 25}px; line-height: 1.45; color: #b5c6cc; margin: 0; max-width: 540px; }
    img { width: ${w}px; border: 2px solid #d1b82a; box-shadow: 0 18px 50px #0009; display: block; }
  </style><div class="words"><b>BARNACLE</b><h1>${title}</h1><p>${words}</p></div><img src="data:image/png;base64,${app}">`);
  await frame.evaluate(() => document.fonts.ready);
  await frame.screenshot({ path: `${OUT}/screenshot-${n}.png` });
  await frame.close();
}
// Not in December: Barney's Santa hat would date the pictures
test.beforeEach(async ({ page }, info) => { if (info.title !== "kraken") await page.clock.setSystemTime(new Date(2027, 0, 20, 21, 30)); });
const crew = ["Seaspray", "Marrowind", "Brinehart", "Quillfin", "Tidewell", "Saltmoor"];

test("warnings", async ({ page }) => {
  await fakeNative(page, { ...base, blocklist: [
    { pirate: "Grimbilge", ocean: "Emerald", reason: "Left mid-battle with the booty, twice." },
    { pirate: "Scuttlebrow", ocean: "Emerald", reason: "Planked the crew's navigator for fun." }] });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, crew.slice(0, 4).map((p) => line(`${p} has come aboard.`)).join("") + line("Scuttlebrow has come aboard.") + line("Grimbilge has applied for the posted job."));
  await page.waitForTimeout(1500);
  await page.click("[data-tab=warnings]");
  await page.waitForTimeout(600);
  await shot(page, 3, "Know who's coming aboard", "A warning the moment someone on your blocklist applies or boards.");
});

async function pillage(page: Page) {
  // our ship: a war brig (a new battle keeps our ship and takes the enemy's from the log)
  await fakeNative(page, { ...base, settings: { ...base.settings,
    "ivt_damage:pengybr@emerald": JSON.stringify({ ourShip: "war-brig", enemyShip: null, enemyName: null, events: [] }) } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  const g = (p: string, who: string) => line(`${p} swings a devious blow against ${who}, jarring some treasure loose!`);
  await append(page, CHAT, crew.map((p) => line(`${p} has come aboard.`)).join("") +
    line("This vessel is now Pillaging, Average to Hard Brigands and Barbarians.") +
    line("You intercepted the Sloop 'Cowardly Lamprey'!") + g("Marrowind", "Cowardly Lamprey") + g("Seaspray", "Cowardly Lamprey") +
    g("Marrowind", "Cowardly Lamprey") + g("Brinehart", "Cowardly Lamprey") + g("Tidewell", "Cowardly Lamprey") +
    line("The victors plundered 48,250 pieces of eight and 4 units of goods from the defeated vessel.") +
    line("Ye received 1,206 pieces of eight as your initial cut of the booty!") +
    line("You intercepted the Xebec 'Thick Bass'!") + g("Seaspray", "Thick Bass") + g("Quillfin", "Thick Bass") + g("Seaspray", "Thick Bass"));
  await page.waitForTimeout(1800);
}

test("pillage", async ({ page }) => {
  await pillage(page);
  await page.click("[data-tab=pillage]");
  await page.waitForTimeout(600);
  await shot(page, 4, "Greedies counted, pay sorted", "Every greedy hit counted live, and paid by your own rules.");
});

test("damage", async ({ page }) => {
  await pillage(page);
  await page.click("[data-tab=damage]");
  const wide = await page.locator("#card-them .act").first().isVisible();
  const click = async (side: "us" | "them") => {
    await page.locator(wide ? `#card-${side} .act` : `.cmp-btn.${side}`).first().click();
    await page.waitForTimeout(120);
  };
  for (let i = 0; i < 5; i++) await click("them");
  for (let i = 0; i < 2; i++) await click("us");
  await page.waitForTimeout(2500);
  await shot(page, 5, "Keep score of the damage", "Count hits with a click or a shortcut, and post the score to your ship.");
});

test("smh", async ({ page }) => {
  await fakeNative(page, { ...base, settings: { ...base.settings, ivt_mode: "smh" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, crew.map((p) => line(`${p} has come aboard.`)).join("") + line("This vessel is now Exploring the Emerald Ocean."));
  await page.waitForTimeout(1500);
  await page.click('.tabs [data-tab="hunt"]');
  await page.fill("#sync-time", "6:42");
  await page.click("#sync-go");
  for (const p of ["Seaspray", "Marrowind", "Tidewell"]) await tickGunner(page, p);
  await page.waitForTimeout(800);
  await shot(page, 6, "Atlantis on the clock", "The segment clock, Purser Pete's breaks and gunner pay, segment by segment.");
});

test("pirate page", async ({ page }) => {
  test.skip(SHOPPES, "from 2.0 the shoppe has its place");
  await page.setViewportSize({ width: 1040, height: 850 });
  await fakeNative(page, { signedIn: true, settings: { ivt_page_window: "pengybr@emerald", ivt_coffee: JSON.stringify({ firstRun: 1, nextAt: 9e15, shown: 0, off: false }) } });
  await page.goto("/mypage.html");
  await page.evaluate(seedRuns, { count: 40, who: "pengybr@emerald" });
  await page.reload();
  await page.getByRole("button", { name: "Make my page" }).click();
  await page.evaluate((said) => new BroadcastChannel("barnacle-page").postMessage({ said, who: "pengybr@emerald", at: "21:14:09" }), await page.locator(".phrase").textContent());
  await page.getByRole("button", { name: "Set up my page" }).click();
  await page.waitForTimeout(1200);
  await shot(page, 2, "Your pirate, on the web", "Show your best runs on a page of your own. You choose what's on it.");
});

test("shoppe", async ({ page }) => {
  test.skip(!SHOPPES, "shoppes come with 2.0");
  await page.setViewportSize({ width: 900, height: 740 });
  await fakeNative(page, { taxes: { emerald: TAXES }, market: { emerald: MARKET }, settings: { ivt_business_window: "pengybr@emerald", ivt_coffee: JSON.stringify({ firstRun: 1, nextAt: 9e15, shown: 0, off: false }) } });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes);
  await page.reload();
  await page.locator(".shop", { hasText: "Stubborn Anvil" }).getByRole("button", { name: "Open" }).click();
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.scrollBy(0, [...document.querySelectorAll("h1, h2")].find((h) => h.textContent!.includes("Stubborn Anvil"))!.getBoundingClientRect().top - 16));
  await page.waitForTimeout(400);
  await shot(page, 1, "Run your shoppe with a clear head", "What needs you, what you earn, and what everything costs you to make.");
});

test("kraken", async ({ page }) => {
  const GAME = "C:\\pp\\yohoho_1000.log", stamp = "2027/01/20 20:00:0";
  const log = (text: string) => append(page, GAME, `${stamp}6:500 INFO hn.doLog: ${text}\n`);
  await page.clock.install({ time: new Date(2027, 0, 20, 20, 0, 5) });
  await fakeNative(page, { ...base, clientLogs: [GAME], settings: { ...base.settings, ivt_log_path: CHAT, ivt_mode: "smh" }, files: { ...base.files,
    [GAME]: `${stamp}0:000 INFO hn.doLog: Vessel change [ovid=-1, nvid=900]\n${stamp}0:001 INFO hn.doLog: Got vessel object [vobj=Pengybr (900, Midnight Aurora, powderboat)]\n` } });
  await page.goto("/");
  await page.clock.runFor(4_000);
  await page.click('.tabs [data-tab="kraken"]');
  const say = (...lines: string[]) => append(page, CHAT, lines.map((l) => `[20:00:06] ${l}\n`).join(""));
  await say("This vessel is now Exploring the Ink-spewing Fiend of the Salty Abyss.", "3 lifeboats have been removed from yer hold and provided to the crew.");
  await log("Skirmish did start.");
  await log("Enabling environment mod for skirmish [mod=kraken]");
  await page.clock.runFor(2_000);
  const loaded = (who: string, what: string) => `${who} loaded 1 ${what} safely aboard the Hot Carp`;
  await say(loaded("Seaspray", "kraken's egg"), loaded("Seaspray", "unit of kraken's ink"), loaded("Marrowind", "kraken's egg"), loaded("Marrowind", "kraken's egg"),
    loaded("Tidewell", "unit of kraken's ink"), loaded("Brinehart", "kraken's egg"), loaded("Brinehart", "unit of kraken's ink"));
  await page.clock.runFor(2_000);
  await log("Kraken head sinking.");
  await page.clock.runFor(9_000);
  await shot(page, SHOPPES ? 2 : 1, "Kraken hunts, turn by turn", "The entry clock, who brought what, and when to get out of the zone.");
});
