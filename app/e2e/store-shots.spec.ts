// Store screenshots (1.6.0): the real app with made-up pirates, one PNG per tab, for docs/store/.
// Off by default; run with STORE_SHOTS=<folder> npx playwright test e2e/store-shots.spec.ts
import { test, type Page } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const OUT = process.env.STORE_SHOTS;
test.skip(!OUT, "only when making Store screenshots");
test.use({ viewport: { width: 430, height: 780 }, deviceScaleFactor: 2 });

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const t = (s: number) => { const d = new Date(Date.UTC(2026, 0, 1, 21, 0, s)); return d.toISOString().slice(11, 19); };
let sec = 0;
const line = (text: string) => `[${t(sec += 7)}] ${text}\n`;
const base = { windows: [PENGYBR], signedIn: true, files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } };
async function shot(page: Page, name: string) {
  await page.screenshot({ path: `${OUT}/app-${name}.png` });
}
const crew = ["Seaspray", "Marrowind", "Brinehart", "Quillfin", "Tidewell", "Saltmoor"];

test("warnings", async ({ page }) => {
  await fakeNative(page, { ...base, blocklist: [
    { pirate: "Grimwake", ocean: "Emerald", reason: "Left mid-battle with the booty, twice." },
    { pirate: "Scuttlebrow", ocean: "Emerald", reason: "Planked the crew's navigator for fun." }] });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, crew.slice(0, 4).map((p) => line(`${p} has come aboard.`)).join("") + line("Scuttlebrow has come aboard.") + line("Grimwake has applied for the posted job."));
  await page.waitForTimeout(1500);
  await page.click("[data-tab=warnings]");
  await page.waitForTimeout(600);
  await shot(page, "warnings");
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
  await shot(page, "pillage");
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
  await shot(page, "damage");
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
  for (const p of ["Seaspray", "Marrowind", "Tidewell"]) await page.locator("#gunner-list label", { hasText: p }).click();
  await page.waitForTimeout(800);
  await shot(page, "smh");
});
