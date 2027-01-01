// SMH mode: the banner, the Hunt tab, the segment clock, gunner pay, Purser Pete, and History.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative, tickGunner, toMode } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = {
  windows: [PENGYBR],
  files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" },
};

test("a monster hunt offers SMH mode, which swaps Pillage and Damage for Hunt", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, "[21:01:00] This vessel is now Exploring the Ink-spewing Fiend of the Salty Abyss.\n");
  await expect(page.locator("#mode-banner")).toContainText("sea monster hunt");
  await page.click("#mode-banner-yes");
  await expect(page.locator('.tabs [data-tab="hunt"]')).toBeVisible();
  await expect(page.locator('.tabs [data-tab="pillage"]')).toBeHidden();
  await expect(page.locator('.tabs [data-tab="damage"]')).toBeHidden();
  await expect(page.locator('.tabs [data-tab="crew"]')).toBeVisible();
  await expect(page.locator("#mode-smh")).toHaveClass(/on/);
  // And back.
  await toMode(page, "pillage");
  await expect(page.locator('.tabs [data-tab="damage"]')).toBeVisible();
});

test("sync the clock, a segment ends, gunners are paid; Pete holds the break", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 28, 12, 0) }); // hours from the times in the chat lines below, so they count as "now". With the real clock it failed for some minutes a day.
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_mode: "smh" } });
  await page.goto("/");
  await page.clock.runFor(1500);
  await append(page, CHAT, "[21:02:00] Blinkbarrel has come aboard.\n[21:02:05] Jackabilge has come aboard.\n[21:02:09] Gingerbilge has come aboard.\n");
  await page.clock.runFor(1500);
  await page.click('.tabs [data-tab="hunt"]');

  // Type the game's counter: 0:20 left in segment 1.
  await page.fill("#sync-time", "0:20");
  await page.click("#sync-go");
  await expect(page.locator("#hunt-seg")).toHaveText("Segment 1");
  await expect(page.locator("#hunt-left")).toHaveText("0:20");

  // Tick two gunners (Gingerbilge is only a backup today), 7,000 each. Pirates who haven't gunned yet are
  // folded under "Others aboard" (beta.3).
  await expect(page.locator("#gunner-list details.others summary")).toHaveText("Others aboard (3)");
  await tickGunner(page, "Blinkbarrel");
  await tickGunner(page, "Jackabilge");
  await page.fill("#gunner-amount", "7,000");
  await page.locator("#gunner-amount").blur();

  // The segment ends: the duty report, then the break; the pay card appears.
  await page.clock.runFor(21_000);
  await expect(page.locator("#hunt-phase")).toContainText("duty report");
  await expect(page.locator("#paycard-title")).toHaveText("Segment 1 ended");
  await expect(page.locator("#paycard-who")).toHaveText("Pay Blinkbarrel, Jackabilge 7,000 each (14,000 PoE).");

  // Pay: one /pay each, confirmed by the game's "Success" lines.
  await page.click("#paycard-pay");
  await expect.poll(async () => (await calls(page, "game_command")).length).toBe(1);
  await append(page, CHAT, "[21:03:00] Success: 7,000 pieces of eight sent to Blinkbarrel.\n");
  await page.clock.runFor(1500);
  await expect.poll(async () => (await calls(page, "game_command")).length).toBe(2);
  await append(page, CHAT, "[21:03:02] Success: 7,000 pieces of eight sent to Jackabilge.\n");
  await page.clock.runFor(1500);
  const pays = (await calls(page, "game_command")).map((c: any) => c.command);
  expect(pays).toEqual([{ kind: "pay", pirate: "Blinkbarrel", amount: 7000 }, { kind: "pay", pirate: "Jackabilge", amount: 7000 }]);
  await expect(page.locator("#hunt-log")).toContainText("Segment 1: paid Blinkbarrel, Jackabilge 7,000 each");
  await expect(page.locator("#hunt-paycard")).toBeHidden();

  // Segment 2 runs 10:30 after the break. Purser Pete appears at its end and holds the break.
  await page.clock.runFor(74_000);
  await expect(page.locator("#hunt-seg")).toHaveText("Segment 2");
  await page.clock.runFor(630_000 - 3_000);
  await append(page, CHAT, "[21:15:00] The purser is checking a manifest. Stand by.\n");
  await page.clock.runFor(1500);
  await expect(page.locator("#hunt-phase")).toContainText("Purser Pete");
  await expect(page.locator("#paycard-title")).toHaveText("Segment 2 ended");
  await page.clock.runFor(16_000);
  await append(page, CHAT, "[21:15:16] Manifest checked.\n");
  await page.clock.runFor(1500);
  // 1.5.5: the 1:00 break starts as soon as the manifest is checked (no duty report after Pete)
  await expect(page.locator("#hunt-phase")).toContainText("break");
  await expect(page.locator("#hunt-left")).toHaveText(/^0:5\d$/);

  // End the hunt: it's in History (Pillage tab, back in Pillage mode).
  await page.click("#paycard-skip");
  await page.click("#hunt-end");
  await toMode(page, "pillage");
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#view-history");
  await expect(page.locator("#history-list li").first()).toContainText("SMH");
  await expect(page.locator("#history-list li").first()).toContainText("2 segments");
  await expect(page.locator("#history-list li").first()).toContainText("gunner pay 14,000");
});

test("gunner pay doesn't count as greedy pay", async ({ page }) => {
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_mode: "smh" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, "[21:03:00] Success: 7,000 pieces of eight sent to Blinkbarrel.\n");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => localStorage.getItem("ivt_paid:pengybr@emerald"))).toBeNull();
});

test("automatic gunner pay never pays while the officer is away from the keyboard", async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 29, 12, 0, 0) }); // far from the times in the log: near them, the app goes by the log
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_mode: "smh" } });
  await page.goto("/");
  await page.clock.runFor(1500);
  await append(page, CHAT, "[21:02:00] Blinkbarrel has come aboard.\n");
  await page.clock.runFor(1500);
  await page.click('.tabs [data-tab="hunt"]');
  await page.fill("#sync-time", "0:20");
  await page.click("#sync-go");
  await tickGunner(page, "Blinkbarrel");
  await page.check("#gunner-auto");
  // Away for 6 minutes when the segment ends (the game confirms it): nothing is typed
  await page.evaluate(() => { (window as any).__idle = 360; });
  await page.clock.runFor(21_000);
  await append(page, CHAT, `[${await page.evaluate(() => new Date().toTimeString().slice(0, 8))}] Ye received 4,000 pieces of eight from treasure recently hauled aboard!\n`);
  await page.clock.runFor(4_000);
  expect(await calls(page, "game_command")).toHaveLength(0);
  await expect(page.locator("#paycard-status")).toContainText("away from the keyboard");
  // Back: paying by hand still works
  await page.evaluate(() => { (window as any).__idle = 1; });
  await page.click("#paycard-pay");
  await expect.poll(async () => (await calls(page, "game_command")).length).toBe(1);
});
