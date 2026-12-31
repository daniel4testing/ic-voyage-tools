// 1.7: one thank-you line in vessel chat after you divide the booty (issue #48).
import { expect, test, type Page } from "@playwright/test";
import { THANKS_LINE } from "../src/thanks";
import { PENGYBR, append, calls, fakeNative, type World } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1796852243486.log";
const start = "[20:00:00] Going aboard the Hot Carp...\n[20:00:05] This vessel is now Pillaging, Average Brigands.\n";
const battle = "[20:05:00] You intercepted the War Frigate 'One'!\n[20:08:00] The victors plundered 50,000 pieces of eight and 10 units of goods from the defeated vessel.\n[20:08:00] Ye received 1000 pieces of eight as your initial cut of the booty!\n";
const divided = (who: string) => `[21:00:00] ${who} is dividing the booty.\n[21:00:10] The booty has been divided!\n`;
/** The thank-you shows in the game's chat, as the real game would log it. */
async function inChat(page: Page) {
  await expect.poll(async () => (await thanks(page)).length, { timeout: 15000 }).toBe(1);
  await append(page, CHAT, `[21:00:15] Pengybr shouts, "${THANKS_LINE.replace("/vessel /shout ", "")}"\n`);
}
const thanks = async (page: Page) => (await calls(page, "game_command")).filter((c: any) => c.command.kind === "thanks");

async function open(page: Page, world: World = {}, settings: Record<string, string> = {}) {
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: start }, ...world,
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ...settings } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
}

test("on by default: posted once, after you divide the booty", async ({ page }) => {
  await open(page);
  await expect(page.locator("#thanks-on")).toBeChecked();
  await append(page, CHAT, battle + divided("Pengybr"));
  await inChat(page);
  await expect(page.locator("#thanks-status")).toHaveText(/^Thank-you posted at \d\d:\d\d\.$/, { timeout: 15000 });
  const sent = await thanks(page);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ bringToFront: false, pirate: "Pengybr" });
  await append(page, CHAT, "[21:00:20] The booty has been divided!\n"); // the same pillage never gets a second one
  await page.waitForTimeout(5000);
  expect(await thanks(page)).toHaveLength(1);
});

test("not posted when someone else divides", async ({ page }) => {
  await open(page);
  await append(page, CHAT, battle + divided("Tangbarrel"));
  await expect(page.locator("#thanks-status")).toHaveText("Thank-you not posted: Tangbarrel divided the booty.");
  await page.waitForTimeout(4500);
  expect(await thanks(page)).toHaveLength(0);
});

test("not posted with no battles, or after ending by hand", async ({ page }) => {
  await open(page);
  await append(page, CHAT, divided("Pengybr"));
  await page.waitForTimeout(1500);
  await append(page, CHAT, "[21:10:00] This vessel is now Pillaging, Average Brigands.\n" + battle);
  await expect(page.locator("#battles li")).toHaveCount(1);
  await page.click('.tabs [data-tab="pillage"]'); // the battle opened the Damage tab
  await page.click("#end-pillage-btn");
  await append(page, CHAT, divided("Pengybr"));
  await page.waitForTimeout(5500);
  expect(await thanks(page)).toHaveLength(0);
});

test("unticked: nothing goes out, and it stays off", async ({ page }) => {
  await open(page);
  await page.click("#thanks-on");
  await append(page, CHAT, battle + divided("Pengybr"));
  await page.waitForTimeout(5500);
  expect(await thanks(page)).toHaveLength(0);
  await page.reload();
  await page.click('.tabs [data-tab="pillage"]');
  await expect(page.locator("#thanks-on")).not.toBeChecked();
});

test("old lines read on start-up don't post", async ({ page }) => {
  await open(page, { files: { [CHAT]: start + battle + divided("Pengybr") } }, { ivt_log_offsets: JSON.stringify({ [CHAT]: start.length }) });
  await expect(page.locator("#battles li")).toHaveCount(1); // it did catch up on them
  await page.waitForTimeout(4500);
  expect(await thanks(page)).toHaveLength(0);
});

test("away from the keyboard: skipped, with the reason", async ({ page }) => {
  await open(page);
  await page.evaluate(() => { (window as any).__idle = 600; });
  await append(page, CHAT, battle + divided("Pengybr"));
  await expect(page.locator("#thanks-status")).toHaveText("Thank-you not posted: you've been away from the keyboard.", { timeout: 15000 });
  expect(await thanks(page)).toHaveLength(0);
});

test("in a puzzle: waits until it's over", async ({ page }) => {
  const line = (time: string, text: string) => `2026/12/10 ${time}:000 INFO hn.doLog: ${text}\n`;
  const inGame = line("18:00:00", "Entering game gunnery.GunneryObject:1(Pengybr):0.") +
    line("18:01:00", "Setting player index to 0.");
  await open(page, { clientLogs: [GAME], files: { [CHAT]: start, [GAME]: inGame } });
  await append(page, CHAT, battle + divided("Pengybr"));
  await expect(page.locator("#thanks-status")).toHaveText("Waiting until you finish your puzzle to thank the crew.", { timeout: 15000 });
  expect(await thanks(page)).toHaveLength(0);
  await append(page, GAME, line("18:05:00", "Popped top of stack into view [fromStack=class com.threerings.yohoho.sea.vessel.client.lq, replaced=class com.threerings.piracy.puzzle.duty.gunnery.GunneryPanel]"));
  await inChat(page);
  await expect(page.locator("#thanks-status")).toHaveText(/^Thank-you posted/, { timeout: 15000 });
  expect(await thanks(page)).toHaveLength(1);
});

test("Copy, and it fits a 280 px docked window", async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 900 });
  await open(page);
  await page.click("#thanks-copy");
  expect(await page.evaluate(() => (window as any).__clipboard)).toBe("/vessel /shout Thanks for jobbing, mates! This pillage was powered by Barnacle, the definitive Voyage Tools for YPP. Get it here: https://barnacle.here/download");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(280);
});
