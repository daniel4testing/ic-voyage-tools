// The pretend pillage (1.8): plays from start to end, and touches nothing outside its own window.
import { expect, test } from "@playwright/test";
import { PENGYBR, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\Users\\me\\Documents\\Pengybr_emerald_chat.txt";
const world = { windows: [PENGYBR], files: { [CHAT]: "[21:00:00] Hello\n" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_autoplank: "on", ivt_greedy_post: "auto" } };

test("plays by itself in about a minute, with nothing typed, sent or saved", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, world);
  await page.goto("/");
  await page.clock.runFor(3000);
  const kept = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /pillage|paid|history|crew|damage|mylist/.test(k)).sort()));
  const before = await kept();
  await page.click('.tabs [data-tab="settings"]');
  await page.click("#practice-btn");
  await expect(page.locator("#practice")).toContainText("Example · 1 of 6");
  await page.clock.runFor(12_000);
  await expect(page.locator(".pr-warning")).toContainText("Pretendpeggotty");
  await page.clock.runFor(45_000);
  await expect(page.locator(".pr-show")).toContainText("Imaginarybart2 × 5,000 = 10,000 PoE");
  await expect(page.locator(".pr-show")).toContainText("Madeupmargaret1 × 5,000 = 5,000 PoE");
  await page.locator("#practice button", { hasText: "Done" }).click();
  await expect(page.locator("#practice")).toBeHidden();
  await page.clock.runFor(5000);
  expect(await calls(page, "game_command")).toHaveLength(0);
  expect(await calls(page, "discord_notify")).toHaveLength(0);
  expect(await kept()).toBe(before);
  await expect(page.locator("#badge")).toBeHidden();
});

test("Pause holds it, Next moves on, Escape closes it back into the guide", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { windows: [], showGuide: true });
  await page.goto("/");
  await page.locator("#guide-body button", { hasText: "Show me a pretend pillage" }).click();
  await page.locator("#practice button", { hasText: "Pause" }).click();
  await page.clock.runFor(30_000);
  await expect(page.locator("#practice")).toContainText("Example · 1 of 6");
  for (let i = 2; i <= 6; i++) {
    await page.locator("#practice button", { hasText: "Next" }).click();
    await expect(page.locator("#practice")).toContainText(`Example · ${i} of 6`);
  }
  await page.keyboard.press("Escape");
  await expect(page.locator("#practice")).toBeHidden();
  await expect(page.locator("#guide-title")).toHaveText("Welcome aboard");
});
