// Help-page pictures (1.6.0): the real app with made-up pirates, one PNG per picture in docs/help/img/.
// Off by default; run with HELP_SHOTS=<folder> npx playwright test e2e/help-shots.spec.ts
// Each picture is the app's window at 380 px wide (or one card of it), the size the help pages show.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedRuns } from "./history-seed";
import { MARKET, TAXES } from "./business-seed";
import { SUPPLY_MARKET } from "./supply-seed";
import { drawGame } from "./business-seed";
import { seedGoals, seedMoves, seedSharing, seedShoppes, seedSupply } from "./shoppe-world";
import { PENGYBR, append, fakeNative, type World, tickGunner, toMode } from "./fake-native";

const OUT = process.env.HELP_SHOTS;
test.skip(!OUT, "only when making help pictures");
test.use({ deviceScaleFactor: 1 });

const CHAT = "C:\\Users\\me\\Documents\\Pengybr_emerald_chat.txt";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1.log";
const linked = { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" };
const base: World = { windows: [PENGYBR], files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" }, settings: linked };
const crew = ["Seaspray", "Marrowind", "Brinehart", "Quillfin", "Tidewell"];

async function open(page: Page, world: World, height = 640) {
  await page.setViewportSize({ width: 380, height });
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
}
const tab = (page: Page, name: string) => page.click(`.tabs [data-tab="${name}"]`);
const shot = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}.png` });

// ---- sink runs (1.9) ----
test("sink-run", async ({ page }) => {
  await open(page, { ...base, settings: { ...linked, ivt_mode: "smh" } }, 860);
  await tab(page, "hunt");
  await page.click("#hk-sink");
  await page.fill("#sr-sinks", "10");
  await page.click("#sr-go");
  const all = [...crew, "Coralline", "Oldgregor", "Saltywren"], now = () => new Date().toTimeString().slice(0, 8);
  const sent = (who: string, n: number) => `[${now()}] Ye have received ${n.toLocaleString("en-US")} pieces of eight from ${who}.\n`;
  const board = () => all.map((p) => `[${now()}] ${p} has come aboard.\n`).join("");
  await append(page, CHAT, board() + sent("Seaspray", 150000) + sent("Marrowind", 150000) + sent("Brinehart", 45000) + sent("Quillfin", 15000) + sent("Tidewell", 20000) + sent("Coralline", 150000) + sent("Oldgregor", 30000) + sent("Saltywren", 15000));
  await page.waitForTimeout(1500);
  const at = now();
  await append(page, CHAT, `[${at}] The ship has been sunk!\n` + all.map((p) => `[${at}] ${p} has left the vessel.\n`).join(""));
  await page.waitForTimeout(1500);
  await append(page, CHAT, `[${now()}] Going aboard the Grumpy Halibut...\n` + board());
  await page.waitForTimeout(1500);
  await expect(page.locator("#sr-owe")).toHaveText("3 owe");
  await shot(page, "sink-run");
});

// ---- setup ----
test("guide-welcome", async ({ page }) => {
  await open(page, { ...base, settings: {}, showGuide: true });
  await expect(page.locator("#guide-title")).toHaveText("Welcome aboard");
  await page.waitForTimeout(400);
  await shot(page, "guide-welcome");
  await page.click("#guide-next");
  await expect(page.locator("#guide-title")).toHaveText("What Barnacle reads");
  await shot(page, "guide-reads");
});

// 1.8: the first five minutes
const PLAYED = `====== 2026/12/22 ======
[21:00:00] Going aboard the Hot Carp...
[21:01:00] This vessel is now Pillaging.
${["Grumpy Herring", "Mean Mackerel", "Sour Sardine", "Salty Sprat"].map((e, i) => `[21:0${i + 2}:00] You intercepted the Sloop '${e}'!
[21:0${i + 2}:10] Hot Carp has grappled ${e}. A melee breaks out between the crews!
${crew.slice(0, 3).flatMap((c, n) => Array(3 - n).fill(`[21:0${i + 2}:20] ${c} swings a devious blow against Lazy Jack, jarring some treasure loose!`)).join("\n")}
[21:0${i + 2}:30] The victors plundered 6,480 pieces of eight from the defeated vessel.
${i === 2 ? "[21:04:31] Arr" : `[21:0${i + 2}:31] Ye received 1,215 pieces of eight as your initial cut of the booty!`}`).join("\n")}
[21:30:00] The booty has been divided!
`;
const guided = (files: Record<string, string>): World => ({ windows: [], files, settings: {}, showGuide: true });
test("guide-is-this-you", async ({ page }) => {
  await open(page, guided({ [CHAT]: PLAYED, "C:\\Users\\me\\Seaspray_meridian_log": "[21:00:00] Ahoy\n" }));
  await page.click("#guide-next");
  await page.click("#guide-next");
  await expect(page.locator("#guide-title")).toHaveText("Is this you?");
  await shot(page, "guide-is-this-you");
});
test("guide-last-pillage, guide-discord", async ({ page }) => {
  await open(page, { ...guided({ [CHAT]: PLAYED }), windows: [PENGYBR] });
  await page.click("#guide-next");
  await page.click("#guide-next");
  await expect(page.locator(".first-look")).toBeVisible();
  await shot(page, "guide-last-pillage");
  await page.click("#guide-next");
  await shot(page, "guide-discord");
});
test("pretend-pillage", async ({ page }) => {
  await open(page, guided({}), 700);
  await page.locator("#guide-body button", { hasText: "pretend pillage" }).click();
  const next = page.locator("#practice button", { hasText: "Next" });
  await next.click(); await page.waitForTimeout(1700);
  if (process.env.HELP_EXTRA) await shot(page, "x-practice-warning");
  await next.click(); await next.click(); await page.waitForTimeout(7200);
  await shot(page, "pretend-pillage");
  await next.click(); await next.click(); await page.waitForTimeout(1700);
  if (process.env.HELP_EXTRA) await shot(page, "x-practice-pay");
});

test("getting-started", async ({ page }) => {
  await open(page, { windows: [], files: {}, settings: {} });
  await tab(page, "warnings");
  await page.waitForTimeout(400);
  await shot(page, "getting-started");
});

// ---- chat log ----
test("settings-chat-log", async ({ page }) => {
  await open(page, { windows: [PENGYBR], files: {}, settings: { ivt_checklist_hidden: "1" } });
  await tab(page, "settings");
  await page.waitForTimeout(400);
  await shot(page, "settings-chat-log");
});

test("chat-log-chosen", async ({ page }) => {
  await open(page, { windows: [PENGYBR], files: {}, settings: { ivt_checklist_hidden: "1" } });
  await tab(page, "settings");
  await page.evaluate((p) => { const g = window as any; g.__files[p] = "[21:00:00] Going aboard the Hot Carp...\n"; g.__pick = p; }, CHAT);
  await page.click("#log-btn");
  await page.waitForTimeout(1500);
  await shot(page, "chat-log-chosen");
});

test("chat-log-refused", async ({ page }) => {
  await open(page, { windows: [PENGYBR], files: {}, settings: { ivt_checklist_hidden: "1" } });
  await tab(page, "settings");
  await page.evaluate(() => { (window as any).__pick = "C:\\Program Files\\Puzzle Pirates\\PuzzlePirates.exe"; });
  await page.click("#log-btn");
  await expect(page.locator("#log-error")).toBeVisible();
  await page.waitForTimeout(300);
  await shot(page, "chat-log-refused");
});

// ---- warnings and crew ----
test("warning", async ({ page }) => {
  await open(page, { ...base, signedIn: true, blocklist: [{ pirate: "Saltbilge", ocean: "Emerald", reason: "Left mid-pillage twice and spammed vessel chat." }] });
  await append(page, CHAT, "[21:31:09] Saltbilge has come aboard.\n");
  await page.waitForTimeout(1500);
  await tab(page, "warnings");
  await page.waitForTimeout(400);
  await shot(page, "warning");
});

const skills = (rows: [string, string][]) => `<html><body><b>Piracy Skills</b><table><tbody>${rows.map(([n, v]) =>
  `<tr valign="middle"><td><a href="#"><img src="x.png" alt="${n}"></a></td><td><font size="-1"><b>${v.split("/")[0]}</b>/<b>${v.split("/")[1]}</b></font></td></tr>`).join("")}</tbody></table></body></html>`;

test("crew-skills", async ({ page }) => {
  await open(page, { ...base, pages: {
    "emerald:Quillfin": skills([["Gunning", "Able/Able"], ["Swordfighting", "Respected/Respected"]]),
    "emerald:Brinehart": readFileSync(new URL("../test/fixtures/yoweb-piracy-skills.html", import.meta.url), "utf8"),
    "emerald:Marrowind": skills([["Gunning", "Master/Master"], ["Swordfighting", "Respected/Respected"]]),
  } }, 560);
  await append(page, CHAT, "[21:02:00] Brinehart has come aboard.\n[21:02:06] Marrowind has come aboard.\n[21:05:00] Quillfin has applied for the posted job.\n");
  await page.waitForTimeout(1200);
  await tab(page, "crew");
  await page.click("#skillpick > summary");
  for (const s of ["Gunning", "Swordfighting"]) await page.locator("#skill-chips label, #skill-chips button", { hasText: s }).first().click();
  await page.click("#skillpick > summary");
  await expect(page.locator("#tab-crew")).toContainText("Grand-Master", { timeout: 30_000 });
  await expect(page.locator("#applicant-rows")).toContainText("Able", { timeout: 30_000 });
  await page.waitForTimeout(8000);
  await shot(page, "crew-skills");
});

// ---- pillage ----
async function pillage(page: Page, height = 760, signedIn = false) {
  await open(page, { ...base, signedIn, settings: { ...linked, ivt_auto_tabs: "off",
    "ivt_damage:pengybr@emerald": JSON.stringify({ ourShip: "war-brig", enemyShip: null, enemyName: null, events: [] }) } }, height);
  const at = (t: string, s: string) => `[${t}] ${s}\n`;
  const g = (t: string, p: string, who: string) => at(t, `${p} swings a devious blow against ${who}, jarring some treasure loose!`);
  await append(page, CHAT, crew.map((p, i) => at(`19:0${i}:30`, `${p} has come aboard.`)).join("") +
    at("19:05:00", "This vessel is now Pillaging, Average to Hard Brigands and Barbarians.") +
    at("19:10:00", "You intercepted the Sloop 'Cowardly Lamprey'!") + g("19:12:00", "Marrowind", "Cowardly Lamprey") +
    g("19:12:20", "Seaspray", "Cowardly Lamprey") + g("19:12:40", "Marrowind", "Cowardly Lamprey") + g("19:13:00", "Brinehart", "Cowardly Lamprey") +
    at("19:14:00", "The victors plundered 48,250 pieces of eight and 4 units of goods from the defeated vessel.") +
    at("19:14:00", "Ye received 1,206 pieces of eight as your initial cut of the booty!") +
    at("19:30:00", "You intercepted the Xebec 'Thick Bass'!") + g("19:32:00", "Seaspray", "Thick Bass") +
    g("19:32:30", "Quillfin", "Thick Bass") + g("19:33:00", "Seaspray", "Thick Bass"));
  await page.waitForTimeout(1800);
  await tab(page, "pillage");
  await page.waitForTimeout(300);
}

test("greedies-this-battle", async ({ page }) => {
  await pillage(page);
  await page.click("#gv-battle");
  await page.waitForTimeout(300);
  await shot(page, "greedies-this-battle");
});

test("greedies-whole-pillage", async ({ page }) => {
  await pillage(page);
  await page.click("#gv-pillage");
  await page.waitForTimeout(300);
  await shot(page, "greedies-whole-pillage");
});

test("pay-rules", async ({ page }) => {
  await pillage(page, 992);
  await page.click("#rules > summary");
  await page.waitForTimeout(300);
  await page.locator("#rules").screenshot({ path: `${OUT}/pay-rules.png` });
});

test("handoff-give", async ({ page }) => {
  await pillage(page, 760, true);
  await page.click("#handoff-give");
  await expect(page.locator("#handoff-give-panel")).toBeVisible();
  await page.waitForTimeout(800);
  await page.locator("#handoff-give-panel").screenshot({ path: `${OUT}/handoff-give.png` });
});

// ---- damage ----
test("damage-compact", async ({ page }) => {
  await pillage(page, 640);
  await tab(page, "damage");
  const wide = await page.locator("#card-them .act").first().isVisible();
  const click = async (side: "us" | "them") => {
    await page.locator(wide ? `#card-${side} .act` : `.cmp-btn.${side}`).first().click();
    await page.waitForTimeout(120);
  };
  for (let i = 0; i < 4; i++) await click("them");
  await click("us");
  await page.waitForTimeout(2500);
  await shot(page, "damage-compact");
});

// ---- sea monster hunts ----
async function hunt(page: Page) {
  await page.clock.install();
  await page.setViewportSize({ width: 380, height: 760 });
  await fakeNative(page, { ...base, settings: { ...linked, ivt_mode: "smh" } });
  await page.goto("/");
  await page.clock.runFor(1500);
  await append(page, CHAT, "[21:02:00] Blinkbarrel has come aboard.\n[21:02:05] Gingerbilge has come aboard.\n[21:02:09] Jackabilge has come aboard.\n");
  await page.clock.runFor(1500);
  await tab(page, "hunt");
}

test("hunt-sync", async ({ page }) => {
  await hunt(page);
  await page.clock.runFor(500);
  await shot(page, "hunt-sync");
});

test("hunt-pay", async ({ page }) => {
  await hunt(page);
  await page.fill("#sync-time", "0:20");
  await page.click("#sync-go");
  for (const p of ["Blinkbarrel", "Jackabilge"]) await tickGunner(page, p);
  await page.clock.runFor(21_000);
  await expect(page.locator("#paycard-title")).toHaveText("Segment 1 ended");
  await page.clock.runFor(30_000);
  await shot(page, "hunt-pay");
});

// ---- Discord DMs ----
const dmWorld: World = { ...base, signedIn: true, clientLogs: [GAME], files: { ...base.files,
  [GAME]: "2026/12/11 21:00:00:000 INFO hn.doLog: Entering game gunnery.GunneryObject:1(Pengybr):0.\n" } };

test("discord-dms-agree", async ({ page }) => {
  await open(page, dmWorld, 760);
  await tab(page, "settings");
  await page.selectOption("#fw-what", "tells");
  await expect(page.locator("#consent")).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, "discord-dms-agree");
});

test("discord-dms-settings", async ({ page }) => {
  await open(page, { ...dmWorld, settings: { ...linked, ivt_forward: JSON.stringify({ consent: 1, what: "tells", trade: false, global: false,
    words: ["pengybr", "smh"], whenIdle: true, whenPuzzling: true, idleWarn: true }) } });
  await tab(page, "settings");
  await page.locator("h2", { hasText: "Discord DMs" }).scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector("h2.group-title[data-icon=bottle]")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(400);
  await shot(page, "discord-dms-settings");
});

// ---- the windows of 2.0: 900 px wide, as wide as the help page can show with the words still readable ----
async function wide(page: Page, path: string, settings: Record<string, string>, more: World = {}) {
  await page.setViewportSize({ width: 900, height: 700 });
  await fakeNative(page, { ...more, settings });
  await page.goto(path);
}
async function shoppes(page: Page, more: World = {}) {
  await wide(page, "/business.html", { ivt_business_window: "pengybr@emerald", ivt_coffee: JSON.stringify({ firstRun: 1, nextAt: 9e15, shown: 0, off: false }) }, { taxes: { emerald: TAXES }, market: { emerald: MARKET }, ...more });
  await page.evaluate(seedShoppes);
  await page.reload();
  await expect(page.locator(".shop")).toHaveCount(3);
}
/** From the top of the window down to `last`. */
async function until(page: Page, name: string, last: string, most = 760) {
  await page.waitForTimeout(500);
  const box = await page.locator(last).first().boundingBox();
  await page.setViewportSize({ width: 900, height: Math.round(Math.min(most, box!.y + box!.height + 16)) });
  await page.waitForTimeout(200);
  await shot(page, name);
}
test("shoppes", async ({ page }) => { await shoppes(page); await until(page, "shoppes", ".shops", 655); });
for (const [name, tab] of [["shoppe-orders", "orders"], ["shoppe-restock", "restock"], ["shoppe-prices", "prices"], ["shoppe-costs", "costs"], ["shoppe-staff", "staff"]]) test(name, async ({ page }) => {
  await shoppes(page);
  await page.locator(".shop", { hasText: "Stubborn Anvil" }).getByRole("button", { name: "Open" }).click();
  await page.click(`[data-k="tab:${tab}"]`);
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector(".bz-tabs")!.scrollIntoView());
  await page.waitForTimeout(300);
  await shot(page, name);
});
test("shoppe-health", async ({ page }) => {
  await shoppes(page);
  await page.locator(".shop", { hasText: "Stubborn Anvil" }).getByRole("button", { name: "Open" }).click();
  await page.locator(".hl").waitFor();
  await page.waitForTimeout(500);
  await page.locator(".health").screenshot({ path: `${OUT}/shoppe-health.png` });
});
test("shoppe-ledger", async ({ page }) => {
  await shoppes(page);
  await page.click(".bz-nav [data-page=ledger]");
  await until(page, "shoppe-ledger", ".weeks", 900);
});
test("shoppe-moved", async ({ page }) => {
  await shoppes(page);
  await page.evaluate(seedMoves);
  await page.reload();
  await page.locator(".shop", { hasText: "Kelp and Colour" }).getByRole("button", { name: "Open" }).click();
  await page.click('[data-k="tab:ledger"]');
  await page.locator('[data-k="ledger:moves"]').waitFor();
  const card = page.locator(".hp", { has: page.locator("h2", { hasText: "Moved between your shoppes" }) });
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await card.screenshot({ path: `${OUT}/shoppe-moved.png` });
});
test("shoppe-setup", async ({ page }) => {
  test.slow();
  await shoppes(page);
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await page.click("#watch");
  await page.setViewportSize({ width: 340, height: 690 });
  const at = { shoppe: "The Loose Thread", trade: "Weavery", owner: "Pengybr", managers: [], tax: ["Weekly tax:", "4,000", "Due in 3 days."] };
  await drawGame(page, { ...at, staff: { names: ["Gullwing", "Kettledrum", "Seaspray"], open: "Seaspray", wages: ["12", "18", "30"], can: [true, true, false], throughput: 12 } });
  await page.getByRole("button", { name: "Names and pay" }).waitFor({ timeout: 40_000 });
  await page.waitForTimeout(500);
  await shot(page, "shoppe-setup");
});
test("shoppe-goals", async ({ page }) => {
  await shoppes(page);
  await page.evaluate(seedGoals);
  await page.reload();
  await page.click(".bz-nav [data-page=goals]");
  await until(page, "shoppe-goals", ".goals", 735);
});
test("shoppe-highlights", async ({ page }) => {
  await open(page, base, 700);
  await toMode(page, "shoppes");
  await page.evaluate(seedShoppes);
  await page.evaluate(seedGoals);
  await page.reload();
  await page.waitForTimeout(800);
  await tab(page, "highlights");
  await page.locator(".high-list li").first().waitFor();
  await page.waitForTimeout(400);
  await shot(page, "shoppe-highlights");
});
test("shoppe-recipes", async ({ page }) => {
  await shoppes(page);
  await page.evaluate(() => localStorage.setItem("ivt_business_recipes", JSON.stringify({ item: "Purple paint", qty: 60, chosen: {} })));
  await page.reload();
  await page.click(".bz-nav [data-page=recipes]");
  await until(page, "shoppe-recipes", ".tree", 900);
});
test("shoppe-sharing", async ({ page }) => {
  await shoppes(page, { signedIn: true });
  await page.evaluate(seedSharing);
  await page.reload();
  await page.locator(".shop", { hasText: "Anvil" }).getByRole("button", { name: "Open" }).click();
  await page.locator(".bz-tabs").getByRole("button", { name: "Sharing" }).click();
  await until(page, "shoppe-sharing", ".hw .two", 900);
});
test("shoppe-phone", async ({ page }) => {
  await shoppes(page, { signedIn: true });
  await page.click(".bz-nav [data-page=phone]");
  await page.getByRole("button", { name: "Switch it on" }).click();
  await page.getByRole("button", { name: "Link a phone" }).click();
  await until(page, "shoppe-phone", ".hw .two", 800);
});
test("music-bar", async ({ page }) => {
  await open(page, base, 480);
  await tab(page, "pillage");
  await page.evaluate(() => (window as any).__deliver("music", { title: "Leave Her, Johnny", artist: "The Bilge Rats", playing: true, pos: 95, len: 230, toggle: true, next: true, previous: true }));
  await page.waitForTimeout(700);
  await shot(page, "music-bar");
});
test("full-history", async ({ page }) => {
  await wide(page, "/history.html", { ivt_history_window: "pengybr@emerald" });
  await page.evaluate(seedRuns, { count: 40, who: "pengybr@emerald" });
  await page.reload();
  await expect(page.locator("#list tr").nth(3)).toBeVisible();
  await until(page, "full-history", "#stats", 900);
});
test("my-page", async ({ page }) => {
  await wide(page, "/mypage.html", { ivt_page_window: "pengybr@emerald" }, { signedIn: true });
  await page.evaluate(seedRuns, { count: 40, who: "pengybr@emerald" });
  await page.reload();
  await page.getByRole("button", { name: "Make my page" }).click();
  await page.evaluate((said) => new BroadcastChannel("barnacle-page").postMessage({ said, who: "pengybr@emerald", at: "21:14:09" }), await page.locator(".phrase").textContent());
  await page.getByRole("button", { name: "Set up my page" }).click();
  await expect(page.locator(".preview")).toContainText("Last 30 days");
  await until(page, "my-page", ".pw", 900);
});

// The Supply run (2.0): its own two shoppes and prices
test("the supply run", async ({ page }) => {
  await fakeNative(page, { market: { emerald: SUPPLY_MARKET }, settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 1240 });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes); await page.evaluate(seedSupply);
  await page.evaluate(() => localStorage.setItem("ivt_supply", JSON.stringify({ emerald: { home: "Scrimshaw Island", bids: { "Nettle|Bowditch Island": { price: 105, at: Date.now() } }, homes: { "Scrimshaw Island": { make: { s1: { "Blue dye": 50 }, s2: { "Blue cloth": 200 } } } } } })));
  await page.reload();
  await page.click('[data-page="supply"]');
  await page.locator(".plan tbody tr").first().waitFor();
  await page.waitForTimeout(400);
  await shot(page, "shoppe-supply");
  await page.click('[data-k="supply:make:s2"]');
  await page.getByLabel("How many of each").fill("20");
  await page.getByRole("checkbox", { name: "All: cloth", exact: true }).check();
  await page.getByRole("checkbox", { name: "Black cloth", exact: true }).uncheck();
  await page.waitForTimeout(300);
  await page.locator(".pk-form").screenshot({ path: `${OUT}/shoppe-supply-many.png` });
  await page.click('[data-k="supply:get"]'); await page.click('[data-k="supply:Nettle"]');
  await page.waitForTimeout(400);
  await shot(page, "shoppe-supply-bid");
  await page.click('[data-k="supply:trip"]');
  await page.waitForTimeout(400);
  await shot(page, "shoppe-supply-trip");
});
