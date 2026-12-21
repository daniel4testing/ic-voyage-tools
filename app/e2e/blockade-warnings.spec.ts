// 1.6.5: blockade warnings, with the real Emerald list from Friday's declarations (Dec 18, 2026).
// Saturday on Emerald: Blackthorpe + Kakraphoon at 20:00 UTC, Bowditch + Caravanserai + Kasidim at 21:30, Kiwara at 23:00.
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PENGYBR, calls, fakeNative } from "./fake-native";

const EMERALD = readFileSync(new URL("../test/fixtures/blockades-emerald-2026-12-18.json", import.meta.url), "utf8");
const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = (extra = {}) => ({ windows: [PENGYBR], blockades: { emerald: EMERALD }, files: { [CHAT]: "[17:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" }, ...extra });
const card = (page: any) => page.locator("#blockade-card");

test("one card for the three blockades starting together, 35 minutes before; gone once they start", async ({ page }) => {
  await page.clock.install({ time: Date.parse("2026-12-19T20:54:30Z") });
  await fakeNative(page, world());
  await page.goto("/");
  await page.clock.runFor(45_000);
  await expect(card(page)).toBeVisible();
  await expect(page.locator("#bk-title")).toHaveText("3 blockades: jobbing opens in 5 minutes");
  await expect(page.locator("#bk-list .bk-isle")).toHaveText(["Bowditch Island", "Caravanserai Island", "Kasidim Island"]);
  await expect(page.locator("#bk-list .bk-att").first()).toHaveText("Just Good Business");
  await expect(page.locator("#bk-meta")).toContainText("Jobbing opens at 13:00, the first round starts at 13:30 game time.");
  await expect(page.locator("#bk-art svg.bn-war")).toHaveCount(1);
  await page.clock.runFor(10 * 60_000); // jobbing is open now
  await expect(page.locator("#bk-title")).toContainText("jobbing is open, they start in");
  await page.clock.runFor(25 * 60_000); // they've started
  await expect(card(page)).toBeHidden();
  expect((await calls(page, "fetch_blockades")).every((c: any) => c.ocean === "Emerald")).toBe(true);
});

test("collapsed: one line per blockade, remembered; ✕ closes for good; the Brigand King next", async ({ page }) => {
  await page.clock.install({ time: Date.parse("2026-12-19T20:56:00Z") });
  await fakeNative(page, world());
  await page.goto("/");
  await page.clock.runFor(30_000);
  await page.click("#bk-size");
  await expect(card(page)).toHaveClass(/small/);
  await expect(page.locator("#bk-list .bk-item")).toHaveCount(3);
  await expect(page.locator("#bk-list .vs-short").first()).toBeVisible();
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
  await expect(page.locator("#bk-list .bk-isle")).toHaveText(["Kiwara Island"]);
  await expect(page.locator("#bk-list .bk-att.king")).toHaveText("Brigand King");
});

test("switched off in Settings: no card and no reading of the list", async ({ page }) => {
  await page.clock.install({ time: Date.parse("2026-12-19T20:56:00Z") });
  await fakeNative(page, world({ settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_blockade_warn: "off" } }));
  await page.goto("/");
  await page.clock.runFor(60_000);
  await expect(card(page)).toBeHidden();
  expect(await calls(page, "fetch_blockades")).toHaveLength(0);
});
