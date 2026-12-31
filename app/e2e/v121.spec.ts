// 1.2.1: live greedies (this battle / whole pillage), top basher bonus, automatic tabs,
// only real chat logs, and the Getting started list going away when it should.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const base = {
  windows: [PENGYBR],
  files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n[19:00:05] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" },
};
const greedy = (t: string, who: string) => `[${t}] ${who} swings a devious blow against Wild Dagger, jarring some treasure loose!\n`;

test("greedies update live during a battle, in both views", async ({ page }) => {
  await fakeNative(page, base);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, "[19:05:00] You intercepted the War Frigate 'Cowardly Lamprey'!\n[19:08:00] Hot Carp has grappled Cowardly Lamprey. A melee breaks out between the crews!\n" +
    greedy("19:08:10", "Marrowind") + greedy("19:08:20", "Marrowind") + greedy("19:08:30", "Seaspray"));
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#gv-battle");
  await expect(page.locator("#gv-caption")).toContainText("in progress: counting live");
  await expect(page.locator("#greedy-rows tr")).toHaveText([/Marrowind\s*2/, /Seaspray\s*1/]);
  await page.click("#gv-pillage");
  await expect(page.locator("#greedy-rows tr").first()).toContainText("+2 now");
  await expect(page.locator("#gv-caption")).toContainText("count for pay once it's won");
  // Won: the battle's greedies now count for pay
  await append(page, CHAT, "[19:12:45] The victors plundered 86,727 pieces of eight and 28 units of goods from the defeated vessel.\n[19:12:45] Ye received 2065 pieces of eight as your initial cut of the booty!\n");
  await expect(page.locator("#greedy-rows tr").first()).toContainText("10,000");
  await expect(page.locator("#greedy-rows tr").first()).not.toContainText("now");
  await page.click("#gv-battle");
  await expect(page.locator("#gv-caption")).toContainText("Last battle, vs Cowardly Lamprey (won)");
});

test("top basher bonus in the pay rules", async ({ page }) => {
  await fakeNative(page, { ...base, files: { [CHAT]: base.files[CHAT] + "[19:05:00] You intercepted the War Frigate 'Foo'!\n" + greedy("19:06:00", "Marrowind") + greedy("19:06:10", "Marrowind") + greedy("19:06:20", "Seaspray") +
    "[19:07:00] The victors plundered 50,000 pieces of eight and 1 units of goods from the defeated vessel.\n[19:07:00] Ye received 100 pieces of eight as your initial cut of the booty!\n" } });
  await page.addInitScript(() => { if (!sessionStorage.getItem("__offset")) { sessionStorage.setItem("__offset", "1"); localStorage.setItem("ivt_log_offsets", JSON.stringify({ "C:\\logs\\Pengybr_emerald_x": 0 })); } });
  await page.goto("/");
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#gv-pillage");
  await expect(page.locator("#greedy-rows tr").first()).toContainText("10,000");
  await page.click("#rules summary");
  await expect(page.locator("#r-bonus-rows")).toBeHidden();
  await page.check("#r-bonus");
  await page.fill("#r-bonus-amount", "7000"); await page.locator("#r-bonus-amount").blur();
  await expect(page.locator("#greedy-rows tr").first()).toContainText("17,000");
  await expect(page.locator("#greedy-rows tr").first()).toContainText("Includes 7,000 bonus: top basher");
  await expect(page.locator("#greedy-rows tr").nth(1)).toContainText("5,000");
});

test("tabs switch by themselves: Damage when a battle starts, Pillage 10 s after the grapple", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, base);
  await page.goto("/");
  await page.clock.runFor(1500);
  await page.click('.tabs [data-tab="warnings"]');
  await append(page, CHAT, "[19:05:00] You intercepted the War Frigate 'Slow Lamprey'!\n");
  await page.clock.runFor(1500);
  await expect(page.locator('.tabs [data-tab="damage"]')).toHaveAttribute("aria-selected", "true");
  await append(page, CHAT, "[19:08:00] Hot Carp has grappled Slow Lamprey. A melee breaks out between the crews!\n");
  await page.clock.runFor(7000);
  await expect(page.locator('.tabs [data-tab="damage"]')).toHaveAttribute("aria-selected", "true"); // not yet: time to fill in the report
  await page.clock.runFor(4500);
  await expect(page.locator('.tabs [data-tab="pillage"]')).toHaveAttribute("aria-selected", "true");
  // Never pulled out of Settings, and it can be turned off
  await page.click('.tabs [data-tab="settings"]');
  await append(page, CHAT, "[19:30:00] You intercepted the Xebec 'Thick Bass'!\n");
  await page.clock.runFor(1500);
  await expect(page.locator('.tabs [data-tab="settings"]')).toHaveAttribute("aria-selected", "true");
  await page.uncheck("#auto-tabs");
  await page.click('.tabs [data-tab="warnings"]');
  await append(page, CHAT, "[19:50:00] You intercepted the Xebec 'Bright Halibut'!\n");
  await page.clock.runFor(1500);
  await expect(page.locator('.tabs [data-tab="warnings"]')).toHaveAttribute("aria-selected", "true");
});

test("only a real chat log can be chosen: the game's .exe is refused", async ({ page }) => {
  await fakeNative(page, { ...base, files: { ...base.files, "C:\\Games\\Notes.txt": "shopping list\nmilk\n", "C:\\logs\\Tangbarrel_emerald_x": "[21:00:00] Hello\n" } });
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await page.evaluate(() => { (window as any).__pick = "C:\\Program Files\\Puzzle Pirates\\PuzzlePirates.exe"; });
  await page.click("#log-btn");
  await expect(page.locator("#log-error")).toContainText("isn't a chat log");
  await expect(page.locator("#log")).toContainText("Pengybr_emerald_x"); // unchanged
  await page.evaluate(() => { (window as any).__pick = "C:\\Games\\Notes.txt"; });
  await page.click("#log-btn");
  await expect(page.locator("#log-error")).toContainText("doesn't look like a Puzzle Pirates chat log");
  await page.evaluate(() => { (window as any).__pick = "C:\\logs\\Tangbarrel_emerald_x"; });
  await page.click("#log-btn");
  await expect(page.locator("#log")).toContainText("Tangbarrel_emerald_x");
});

test("Getting started goes away once the required steps are done, without docking or waiting for new chat", async ({ page }) => {
  await fakeNative(page, { ...base, signedIn: true, settings: { ivt_log_paths: base.settings.ivt_log_paths } });
  await page.goto("/");
  await expect(page.locator("#checklist")).toBeHidden({ timeout: 4000 });
});
