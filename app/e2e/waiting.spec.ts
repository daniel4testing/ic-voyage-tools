// 2.0: Barney's waiting game (src/waiting.ts): the boat that sails by when it's quiet, the game it opens, and what stops it.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const open = async (page: Page, settings: Record<string, string> = {}) => {
  await page.clock.install();
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: "[20:00:00] Going aboard the Hot Carp...\n" }, blocklist: [{ pirate: "Badpirate", ocean: "emerald", reason: "left mid-battle" }],
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ...settings } });
  await page.goto("/");
  await page.waitForFunction(() => (window as any).__calls.length > 3);
  await page.clock.runFor(2000);
};
const boat = (page: Page) => page.locator("#wait-boat"), game = (page: Page) => page.locator("#wait"), stopped = (page: Page) => page.locator("#wait .wg-paused");
const play = async (page: Page) => {
  await page.click('.tabs [data-tab="settings"]');
  await page.click("#wait-play");
  await page.locator("#wait .wg-go").click();
  await page.clock.runFor(300);
};

test("he sails by once it's been quiet, and a click on him opens the game", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#wait-play")).toBeHidden(); // found by finding it
  await page.clock.runFor(3 * 60_000);
  await expect(boat(page)).toBeHidden();
  await page.clock.runFor(70_000);
  await expect(boat(page)).toBeVisible();
  await expect(boat(page)).toContainText("Click for a surprise");
  if (process.env.SHOTS) { await page.waitForTimeout(15_000); await page.screenshot({ path: `${process.env.SHOTS}/boat.png` }); } // halfway
  await boat(page).evaluate((b) => (b as HTMLElement).click()); // it moves, so not by its place
  await expect(game(page).getByText("Barney's long wait")).toBeVisible();
  await expect(boat(page)).toBeHidden();
  if (process.env.SHOTS) { await page.clock.runFor(300); await page.screenshot({ path: `${process.env.SHOTS}/game.png` }); }
  await page.getByRole("button", { name: "Back to Barnacle" }).click();
  await expect(game(page)).toBeHidden();
  await expect(page.locator("#wait-play")).toBeVisible();
  expect(errors).toEqual([]);
});

test("he leaves by himself, and doesn't come when he's switched off", async ({ page }) => {
  await open(page);
  await page.clock.runFor(4 * 60_000 + 8000);
  await expect(boat(page)).toBeVisible();
  await page.clock.runFor(33_000);
  await expect(boat(page)).toBeHidden();
  await page.click('.tabs [data-tab="settings"]');
  await page.uncheck("#wait-boat-on");
  await page.clock.runFor(26 * 60_000);
  await expect(boat(page)).toBeHidden();
});

test("he doesn't come in a battle or to an empty chair", async ({ page }) => {
  await open(page);
  await page.evaluate(() => { (window as any).__idle = 400; });
  await page.clock.runFor(5 * 60_000);
  await expect(boat(page)).toBeHidden();
  await page.evaluate(() => { (window as any).__idle = 5; });
  await page.clock.runFor(6000);
  await expect(boat(page)).toBeVisible();
  await append(page, CHAT, "[20:10:10] You intercepted the War Frigate 'Proper Pickerel'!\n"); // and leaves when one starts
  await page.clock.runFor(2500);
  await expect(boat(page)).toBeHidden();
});

for (const [what, line, says] of [
  ["a tell", '[20:01:00] Friend tells ye, "Atlantis is up, hurry"\n', "Atlantis is up, hurry"],
  ["a blocklist warning", "[20:01:00] Badpirate has applied for the posted job.\n", "Blocklist warning"],
  ["the hunt starting", "[20:01:00] This vessel is now Exploring Atlantis.\n", "Your ship is now exploring Atlantis."],
  ["a battle", "[20:01:00] You intercepted the War Frigate 'Proper Pickerel'!\n", "Battle stations!"],
]) test(`${what} stops the game, and it goes on where it was`, async ({ page }) => {
  await open(page, { ivt_wait_found: "1" });
  await play(page);
  await append(page, CHAT, line);
  await page.clock.runFor(1500);
  await expect(stopped(page)).toContainText(says);
  if (process.env.SHOTS && what === "a tell") await page.screenshot({ path: `${process.env.SHOTS}/tell.png` });
  const score = await page.locator("#wait .wg-score").textContent();
  await page.clock.runFor(5000);
  await expect(page.locator("#wait .wg-score")).toHaveText(score!);
  await page.keyboard.press("Space");
  await expect(stopped(page)).toBeHidden();
  await page.clock.runFor(2700);
  expect(Number(await page.locator("#wait .wg-score").textContent())).toBeGreaterThanOrEqual(Number(score));
});

test("Escape pauses, and once more goes back to Barnacle, where the game waits", async ({ page }) => {
  await open(page, { ivt_wait_found: "1" });
  await play(page);
  await page.keyboard.press("Escape");
  await expect(stopped(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(game(page)).toBeHidden();
  await page.click("#wait-play");
  await expect(stopped(page)).toBeVisible();
});
