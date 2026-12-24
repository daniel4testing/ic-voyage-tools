// 1.6.5: blockade warnings, with the real Emerald list from Friday's declarations (Dec 18, 2026).
// Saturday on Emerald: Blackthorpe + Kakraphoon at 20:00 UTC, Bowditch + Caravanserai + Kasidim at 21:30, Kiwara at 23:00.
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PENGYBR, calls, fakeNative } from "./fake-native";

const EMERALD = readFileSync(new URL("../test/fixtures/blockades-emerald-2026-12-18.json", import.meta.url), "utf8");
// The real list taken mid-blockade, Dec 19 at 21:48 UTC: Bowditch, Caravanserai and Kasidim in their first round
const LIVE = readFileSync(new URL("../test/fixtures/blockades-emerald-2026-12-19-live.json", import.meta.url), "utf8");
const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = (extra = {}) => ({ windows: [PENGYBR], blockades: { emerald: EMERALD }, files: { [CHAT]: "[17:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" }, ...extra });
const card = (page: any) => page.locator("#blockade-card");
// Times are shown on the computer's own clock: here, a PC in Brazil
test.use({ timezoneId: "America/Sao_Paulo", locale: "en-GB" });

test("one card for the three blockades starting together, 35 minutes before; stays with the rounds and score once they start", async ({ page }) => {
  await page.clock.install({ time: Date.parse("2026-12-19T20:54:30Z") });
  await fakeNative(page, world());
  await page.goto("/");
  await page.clock.runFor(45_000);
  await expect(card(page)).toBeVisible();
  await expect(page.locator("#bk-title")).toHaveText("3 blockades: jobbing opens in 5 minutes");
  await expect(page.locator("#bk-list .bk-isle")).toHaveText(["Bowditch", "Caravanserai", "Kasidim"]);
  await expect(page.locator("#bk-list .bk-att").first()).toHaveText("Just Good Business");
  await expect(page.locator("#bk-meta")).toContainText("Jobbing opens at 18:00, the first round starts at 18:30 (your time)."); // the PC's clock (Brazil here)
  await expect(page.locator("#bk-art svg.bn-war")).toHaveCount(1);
  await page.clock.runFor(10 * 60_000); // jobbing is open now
  await expect(page.locator("#bk-title")).toContainText("jobbing is open, they start in");
  await page.clock.runFor(25 * 60_000); // they've started; the list shows them live
  await page.evaluate((live) => { (window as any).__blockades = { emerald: live }; }, LIVE);
  await page.clock.runFor(3 * 60_000);
  await expect(card(page)).toBeVisible();
  // every blockade being played on the ocean shares the card: the two from 20:00 UTC (second round) and these three
  await expect(page.locator("#bk-title")).toHaveText("5 blockades under way");
  await expect(page.locator("#bk-list .bk-isle")).toHaveText(["Blackthorpe", "Kakraphoon", "Bowditch", "Caravanserai", "Kasidim"]);
  await expect(page.locator("#bk-meta")).toHaveText("Updated every minute.");
  await expect(page.locator("#bk-list .bk-short").last()).toHaveText("Round 1 · 0–0"); // Kasidim: round, rounds won
  await expect(page.locator("#bk-list .bk-pts").last()).toHaveText("pts 106–0"); // this round's points, attacker first
  await expect(card(page)).toHaveClass(/live/); // Barney small beside the headline once they've started
  await page.click("#bk-size"); // collapsed: the round and the rounds won, the flags, no points
  await expect(page.locator("#bk-list .bk-short")).toHaveText(["Round 2 · 0–1", "Round 2 · 1–0", "Round 1 · 0–0", "Round 1 · 0–0", "Round 1 · 0–0"]);
  await expect(page.locator("#bk-list .bk-pts").first()).toBeHidden();
  await expect(page.locator("#bk-list .bk-flags").first()).toHaveText("No Strings Attached vs No Bamboozles");
  // over: the card goes away by itself
  await page.evaluate(() => { (window as any).__blockades = { emerald: JSON.stringify({ blockades: [] }) }; });
  await page.clock.runFor(2 * 60_000);
  await expect(card(page)).toBeHidden();
  expect((await calls(page, "fetch_blockades")).every((c: any) => c.ocean === "Emerald")).toBe(true);
});

test("on another tab, the Warnings tab shows 1 for a new blockade warning, until it's opened", async ({ page }) => {
  await page.clock.install({ time: Date.parse("2026-12-19T20:54:00Z") });
  await fakeNative(page, world());
  await page.goto("/");
  await page.clock.runFor(1500);
  await page.click('.tabs [data-tab="damage"]');
  await expect(page.locator("#badge")).toBeHidden();
  expect(await calls(page, "plugin:window|request_user_attention")).toHaveLength(0);
  await page.clock.runFor(60_000); // 20:55: the warning
  await expect(page.locator("#badge")).toHaveText("1");
  // it flashes in the taskbar too: docked, the app can be minimised with the game (1.7)
  expect(await calls(page, "plugin:window|request_user_attention")).toHaveLength(1);
  await page.click('.tabs [data-tab="warnings"]');
  await expect(card(page)).toBeVisible();
  await expect(page.locator("#badge")).toBeHidden();
  // Barney fires for you when you open the tab, then every 45 seconds so he never looks stuck
  await page.clock.runFor(500);
  await expect(card(page)).toHaveClass(/bk-play/);
  await page.clock.runFor(3000);
  await expect(card(page)).not.toHaveClass(/bk-play/);
  let fired = false; // within the next 45 seconds he fires again
  for (let t = 0; t < 46 && !fired; t++) { await page.clock.runFor(1000); fired = /bk-play/.test(await card(page).getAttribute("class") ?? ""); }
  expect(fired).toBe(true);
});

test("collapsed: one line per blockade, remembered; ✕ closes for good; the Brigand King next", async ({ page }) => {
  await page.clock.install({ time: Date.parse("2026-12-19T20:56:00Z") });
  await fakeNative(page, world());
  await page.goto("/");
  await page.clock.runFor(30_000);
  await page.click("#bk-size");
  await expect(card(page)).toHaveClass(/small/);
  await expect(page.locator("#bk-list .bk-item")).toHaveCount(3);
  await expect(page.locator("#bk-list .bk-flags").first()).toBeVisible(); // the flags stay when collapsed
  expect(await page.evaluate(() => localStorage.getItem("ivt_blockade_small"))).toBe("true");
  await page.click("#bk-close");
  await expect(card(page)).toBeHidden();
  await page.clock.runFor(60_000);
  await expect(card(page)).toBeHidden(); // stays closed
  // Kiwara (23:00 UTC): arrives collapsed too, with the Brigand King's box
  await page.clock.setSystemTime(Date.parse("2026-12-19T22:25:30Z"));
  await page.clock.runFor(30_000);
  await expect(card(page)).toBeVisible();
  await expect(card(page)).toHaveClass(/small/);
  await expect(page.locator("#bk-list .bk-isle")).toHaveText(["Kiwara"]);
  await expect(page.locator("#bk-list .bk-att.king")).toHaveText("Brigand King");
  // one blockade, collapsed: ▸ and ✕ at the top right, on the island's line, inside the card (beta.4 had them below it)
  const [c, t, isle] = await page.evaluate(() => [document.getElementById("blockade-card")!, document.querySelector(".bk-tools")!, document.querySelector("#bk-list .bk-isle")!]
    .map((e) => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, right: r.right }; }));
  expect(t.bottom).toBeLessThanOrEqual(c.bottom - 4);
  expect(t.top - c.top).toBeLessThan(14);
  expect(c.right - t.right).toBeLessThan(14);
  expect(Math.abs((t.top + t.bottom) / 2 - (isle.top + isle.bottom) / 2)).toBeLessThan(8);
});

test("switched off in Settings: no card and no reading of the list", async ({ page }) => {
  await page.clock.install({ time: Date.parse("2026-12-19T20:56:00Z") });
  await fakeNative(page, world({ settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_blockade_warn: "off" } }));
  await page.goto("/");
  await page.clock.runFor(60_000);
  await expect(card(page)).toBeHidden();
  expect(await calls(page, "fetch_blockades")).toHaveLength(0);
});

test("a warning for new blockades keeps the one being played on the card, under 'Under way' (Meridian, Dec 20)", async ({ page }) => {
  // The real Meridian list Pengybr saved (here served as his ocean's list): Stormy Fell live, three starting at 20:00 UTC
  const MERIDIAN = readFileSync(new URL("../test/fixtures/blockades-meridian-2026-12-20-live-and-soon.json", import.meta.url), "utf8");
  await page.clock.install({ time: 1797796800000 - 40 * 60_000 });
  await fakeNative(page, world({ blockades: { emerald: MERIDIAN } }));
  await page.goto("/");
  await page.clock.runFor(60_000);
  await expect(page.locator("#bk-title")).toHaveText("Blockade under way");
  await page.clock.runFor(6 * 60_000); // the warning for the three at 20:00 UTC
  await expect(page.locator("#bk-title")).toContainText("3 blockades: jobbing opens in");
  await expect(page.locator("#bk-list .bk-isle")).toHaveText(["Drogeo", "Lilac", "Swampfen", "Stormy Fell"]);
  await expect(page.locator("#bk-list .bk-sub")).toHaveText("Under way");
  await expect(page.locator("#bk-list .bk-short").last()).toHaveText("Round 2 · 1–0");
  await page.click("#bk-size"); // collapsed: both still there
  await expect(page.locator("#bk-list .bk-isle")).toHaveCount(4);
});
