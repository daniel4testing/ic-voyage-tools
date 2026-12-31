// The damage counter's wins and losses: per pillage and per pirate, each battle counted once.
import { expect, test } from "@playwright/test";
import { PENGYBR, TANGBARREL, append, fakeNative } from "./fake-native";

const MAIN = "C:\\logs\\Pengybr_emerald_x", ALT = "C:\\logs\\Tangbarrel_emerald_x";
const pillaging = (t: string) => `[${t}] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n`;
const battle = (t: string, enemy: string, won = true) => `[${t}] You intercepted the Xebec '${enemy}'!\n` + (won
  ? `[${t}] The victors plundered 50,000 pieces of eight and 3 units of goods from the defeated vessel.\n[${t}] Ye received 100 pieces of eight as your initial cut of the booty!\n`
  // Lost: the plunder line with no share of the booty after it
  : `[${t}] The victors plundered 40,000 pieces of eight and 2 units of goods from the defeated vessel.\n[${t}] Mol says, "gg"\n[${t}] Mol says, "next"\n[${t}] Mol says, "ok"\n[${t}] Mol says, "go"\n`);
const shown = async (page: any) => ({ wins: Number(await page.locator("#wins").textContent()), losses: Number(await page.locator("#losses").textContent()) });

test("a new pillage starts at 0–0; corrections stay with their pillage", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], files: { [MAIN]: "" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": MAIN }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off",
    ivt_score: JSON.stringify({ wins: 74, losses: 1 }) } }); // an old running tally from 1.4: ignored
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="damage"]');
  await append(page, MAIN, pillaging("19:00:00") + battle("19:05:00", "Hot Mummichog") + battle("19:20:00", "Hot Mummichog"));
  await expect.poll(() => shown(page)).toEqual({ wins: 2, losses: 0 }); // two ships with the same name: two battles, counted once each
  await page.click('[data-score="losses"][data-delta="1"]');
  await expect.poll(() => shown(page)).toEqual({ wins: 2, losses: 1 });
  // A new pillage on another ship (the last one's booty division was missed): back to 0–0, the correction too
  await append(page, MAIN, "[21:00:00] Going aboard the Lunar Mummichog...\n" + pillaging("21:00:05"));
  await expect.poll(() => shown(page)).toEqual({ wins: 0, losses: 0 });
  await append(page, MAIN, battle("21:05:00", "Funny Bullhead"));
  await expect.poll(() => shown(page)).toEqual({ wins: 1, losses: 0 });
});

test("switching between two games and back never counts a battle twice; each pirate has their own score", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { windows: [PENGYBR, TANGBARREL], files: { [MAIN]: pillaging("19:00:00"), [ALT]: pillaging("19:00:00") },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": MAIN, "tangbarrel@emerald": ALT }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off", ivt_follow: "pengybr@emerald" } });
  await page.goto("/");
  await page.clock.runFor(4000);
  await page.click('.tabs [data-tab="damage"]');
  await append(page, MAIN, battle("19:05:00", "Funny Bullhead") + battle("19:20:00", "Lunar Mummichog", false));
  await page.clock.runFor(3000);
  expect(await shown(page)).toEqual({ wins: 1, losses: 1 });
  for (let i = 0; i < 3; i++) {
    // Play the alt for a while, then back to the main
    await page.evaluate((t) => { (window as any).__frontTitle = t; }, TANGBARREL);
    await page.clock.runFor(16_000);
    expect(await shown(page)).toEqual({ wins: 0, losses: 0 }); // Tangbarrel's own pillage
    await page.evaluate((t) => { (window as any).__frontTitle = t; }, PENGYBR);
    await page.clock.runFor(16_000);
    expect(await shown(page)).toEqual({ wins: 1, losses: 1 }); // unchanged, however often it's re-read
  }
});
