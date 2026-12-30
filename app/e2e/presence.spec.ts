// 1.7: Barnacle on your Discord profile. What reaches the native side, and that no name ever does.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, fakeNative, toMode } from "./fake-native";
import { SHOPPES } from "../edition.mjs";
import { seedShoppes } from "./shoppe-world";

const LOG = "C:\\logs\\Pengybr_emerald_x.log";
const sent = (page: Page) => page.evaluate(() => (window as any).__calls.filter((c: any) => c[0] === "set_discord_activity").map((c: any) => c[1].activity));
const last = async (page: Page) => (await sent(page)).at(-1);

const open = async (page: Page, extra: Record<string, unknown> = {}) => {
  await fakeNative(page, { windows: [PENGYBR], files: { [LOG]: "" },
    settings: { ivt_checklist_hidden: "1", ivt_log_paths: JSON.stringify({ "pengybr@emerald": LOG }) }, ...extra });
  await page.goto("/");
};
const pick = async (page: Page, value: string) => { await page.click("[data-tab=settings]"); await page.check(`input[name=presence][value=${value}]`); };

test("starts on only the name, and there's no way to pick nothing", async ({ page }) => {
  await open(page);
  await expect.poll(() => last(page)).toMatchObject({ details: null, state: null, start: null });
  await page.click("[data-tab=settings]");
  await expect(page.locator("input[name=presence]")).toHaveCount(3);
  await expect(page.locator("input[name=presence][value=name]")).toBeChecked();
});

test("a pillage shows what was chosen, never a name, and the choice is remembered", async ({ page }) => {
  await open(page);
  await expect.poll(() => sent(page).then((s) => s.length)).toBeGreaterThan(0);
  const t = new Date().toTimeString().slice(0, 8);
  await page.evaluate(([path, time]) => (window as any).__append(path,
    `[${time}] Going aboard the Sneaky Herring...\n[${time}] This vessel is now Pillaging.\n`), [LOG, t]);
  await pick(page, "doing");
  await expect.poll(() => last(page), { timeout: 15_000 }).toMatchObject({ details: "Pillaging", state: null, start: null });
  await pick(page, "all");
  await expect.poll(() => last(page)).toMatchObject({ details: "Pillaging on Emerald" });
  expect((await last(page)).start).toBeGreaterThan(Date.now() / 1000 - 120);
  expect(JSON.stringify(await sent(page))).not.toMatch(/Pengybr|Herring/);
  await page.reload();
  await page.click("[data-tab=settings]");
  await expect(page.locator("input[name=presence][value=all]")).toBeChecked();
});

test("a blockade being played shows the cannon, without its island or flags", async ({ page }) => {
  const now = Date.now();
  const json = JSON.stringify({ blockades: [{ blockadeId: 7, island: "Kasidim Island", event: false, state: "active", round: 0, roundStarted: true, roundTime: now - 600_000,
    teams: [{ teamId: 1, name: "Just Good Business", role: "attacker", roundsWon: 0, points: 5 }, { teamId: 2, name: "United Armada", role: "defender", roundsWon: 0, points: 3 }] }] });
  await open(page, { blockades: { emerald: json } });
  await pick(page, "all");
  await expect.poll(() => last(page), { timeout: 20_000 }).toMatchObject({ details: "Watching a blockade", state: "Emerald", slot: "blockade", start: Math.floor((now - 600_000) / 1000) });
  expect(JSON.stringify(await sent(page))).not.toMatch(/Kasidim|Business|Armada/);
});

test("on Shoppes: Barney counts coins, with how many shoppes and never their names or money", async ({ page }) => {
  test.skip(!SHOPPES, "shoppes come with 2.0");
  await open(page);
  await page.evaluate(seedShoppes);
  await page.reload();
  await pick(page, "all");
  await expect.poll(() => last(page)).toMatchObject({ details: null, slot: "usual" });
  await toMode(page, "shoppes");
  await expect.poll(() => last(page), { timeout: 15_000 }).toMatchObject({ details: "Minding 3 shoppes", state: "Emerald", slot: "shoppe" });
  expect((await last(page)).start).toBeGreaterThan(Date.now() / 1000 - 60);
  expect(JSON.stringify(await sent(page))).not.toMatch(/Pengybr|Anvil|Kelp|Thread|Admiral|64.?200|81.?300/);
  await toMode(page, "pillage");
  await expect.poll(() => last(page), { timeout: 15_000 }).toMatchObject({ details: null, start: null, slot: "usual" });
});

test("a Kraken Hunt: Barney dodges tentacles, also between two entries, until the run is long over", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 19, 20, 0, 5) });
  const game = "C:\\pp\\yohoho_1000.log";
  await open(page, { files: { [LOG]: "[19:59:00] Going aboard the Imperial Barnacle...\n", [game]: "" }, clientLogs: [game],
    settings: { ivt_checklist_hidden: "1", ivt_mode: "smh", ivt_presence: "all", ivt_log_path: LOG, ivt_log_paths: JSON.stringify({ "pengybr@emerald": LOG }) } });
  await page.clock.runFor(6_000);
  await append(page, LOG, "[20:00:11] 3 lifeboats have been removed from yer hold and provided to the crew.\n");
  await page.clock.runFor(10_000);
  const began = new Date(2026, 11, 19, 20, 0, 11).getTime() / 1000;
  const kraken = { details: "Kraken Hunt", state: "Emerald", slot: "kraken", start: null, end: began + 30 * 60 };
  await expect.poll(() => last(page)).toMatchObject(kraken);
  await page.click('.tabs [data-tab="kraken"]');
  await page.click("#kr-edit");
  await page.fill('#kr-edit-tools [aria-label="Times the kraken was sunk"]', "17"); await page.keyboard.press("Tab");
  await page.click("#kr-edit-tools button:has-text('Done')");
  await page.clock.runFor(6_000);
  await expect.poll(() => last(page)).toMatchObject({ ...kraken, details: "Kraken Hunt: 17 sunk" });
  await page.clock.runFor(35 * 60_000); // the entry is over, the next one could begin any minute
  await expect.poll(() => last(page)).toMatchObject({ ...kraken, details: "Kraken Hunt: 17 sunk", state: "Emerald, between entries", start: began, end: null });
  await page.clock.runFor(15 * 60_000);
  await expect.poll(() => last(page).then((a) => a.slot)).toBe("usual");
  expect(JSON.stringify(await sent(page))).not.toMatch(/Pengybr|Imperial/);
});

test("an Atlantis hunt counts down like the game: the segment, the break, the next segment", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 29, 20, 0, 0) });
  await open(page, { files: { [LOG]: "[19:59:00] Going aboard the Hot Carp...\n" },
    settings: { ivt_checklist_hidden: "1", ivt_mode: "smh", ivt_presence: "all", ivt_log_path: LOG, ivt_log_paths: JSON.stringify({ "pengybr@emerald": LOG }) } });
  await page.clock.runFor(1_500);
  await page.click('.tabs [data-tab="hunt"]');
  await page.fill("#sync-time", "0:20");
  await page.click("#sync-go");
  await page.clock.runFor(6_000);
  const left = async () => { const a = await last(page); return a.end === null ? null : a.end - Math.floor(await page.evaluate(() => Date.now()) / 1000); };
  await expect.poll(() => last(page)).toMatchObject({ details: "SMH on Emerald", state: "Segment 1", start: null });
  expect(await left()).toBeGreaterThanOrEqual(13); expect(await left()).toBeLessThanOrEqual(15);
  await page.clock.runFor(16_000); // 14 seconds left, and it changes right after that
  await expect.poll(() => last(page)).toMatchObject({ state: "Break after segment 1", start: null });
  expect(await left()).toBeGreaterThanOrEqual(70); expect(await left()).toBeLessThanOrEqual(74);
  await page.clock.runFor(75_000);
  await expect.poll(() => last(page)).toMatchObject({ state: "Segment 2", start: null });
  expect(await left()).toBeGreaterThan(620); expect(await left()).toBeLessThanOrEqual(630);
  expect(JSON.stringify(await sent(page))).not.toMatch(/Pengybr|Carp/);
});
