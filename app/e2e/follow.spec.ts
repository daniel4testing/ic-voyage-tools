// Which pirate the app follows with more than one game open.
import { expect, test } from "@playwright/test";
import { PENGYBR, TANGBARREL, calls, fakeNative } from "./fake-native";

const MAIN = "C:\\logs\\Pengybr_emerald_x", ALT = "C:\\logs\\Tangbarrel_emerald_x";
const world = {
  windows: [PENGYBR, TANGBARREL],
  files: { [MAIN]: "[19:00:00] Hello\n", [ALT]: "[19:00:00] Hi\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": MAIN, "tangbarrel@emerald": ALT }), ivt_checklist_hidden: "1", ivt_follow: "pengybr@emerald", ivt_dock: "right" },
};
const following = (page: any) => page.locator("#follow").inputValue();
const lastDock = async (page: any) => (await calls(page, "dock_to_client")).at(-1)?.pirate;

test("playing the alt for 10 seconds switches the chat log and docking to the alt", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, world);
  await page.goto("/");
  await page.clock.runFor(4000);
  await page.click('.tabs [data-tab="settings"]');
  expect(await following(page)).toBe("pengybr@emerald");
  // Main minimized, alt in front
  await page.evaluate((t) => { (window as any).__frontTitle = t; }, TANGBARREL);
  await page.clock.runFor(6000);
  expect(await following(page)).toBe("pengybr@emerald"); // not yet
  await page.clock.runFor(10_000); // switches 10–15 s after (windows are checked every 3 s)
  expect(await following(page)).toBe("tangbarrel@emerald");
  await expect(page.locator("#log")).toHaveText("Tangbarrel_emerald_x");
  await page.clock.runFor(2000);
  expect(await lastDock(page)).toBe("Tangbarrel");
});

test("a quick alt-tab doesn't switch", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, world);
  await page.goto("/");
  await page.clock.runFor(4000);
  await page.click('.tabs [data-tab="settings"]');
  await page.evaluate((t) => { (window as any).__frontTitle = t; }, TANGBARREL);
  await page.clock.runFor(4000);
  await page.evaluate((t) => { (window as any).__frontTitle = t; }, PENGYBR);
  await page.clock.runFor(15_000);
  expect(await following(page)).toBe("pengybr@emerald");
});

test("'Stay with this pirate' never switches", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, world);
  await page.goto("/");
  await page.clock.runFor(4000);
  await page.click('.tabs [data-tab="settings"]');
  await page.selectOption("#follow-mode", "stay");
  await expect(page.locator("#follow-hint")).toContainText("sticks to the pirate");
  await page.evaluate((t) => { (window as any).__frontTitle = t; }, TANGBARREL);
  await page.clock.runFor(60_000);
  expect(await following(page)).toBe("pengybr@emerald");
});

test("starting the app with the alt in front follows the alt straight away", async ({ page }) => {
  await fakeNative(page, world);
  await page.addInitScript((t) => { (window as any).__frontTitle = t; }, TANGBARREL);
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#log")).toHaveText("Tangbarrel_emerald_x", { timeout: 5000 });
});
