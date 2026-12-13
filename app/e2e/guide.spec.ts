// The first-run setup guide, as a brand-new officer sees it.
import { expect, test } from "@playwright/test";
import { PENGYBR, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\Users\\me\\Documents\\Pengybr_emerald_chat.txt";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1796852243486.log";

test("a new officer is walked through setup, each step working as it goes", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showGuide: true, clientLogs: [GAME],
    files: { [CHAT]: "[21:00:00] Hello\n", [GAME]: "2026/12/11 21:00:00:000 INFO hn.doLog: Opened debug log.\n" } });
  await page.goto("/");
  await expect(page.locator("#guide")).toBeVisible();
  await expect(page.locator("#guide-title")).toHaveText("Welcome aboard");
  await page.click("#guide-next");
  // The chat log is found by itself (the game is open, and the file is in Documents)
  await expect(page.locator("#guide-title")).toHaveText("Your chat log");
  await expect(page.locator("#guide-body")).toContainText("✓ Found: Pengybr_emerald_chat.txt (in Documents)");
  // Choosing another by hand still works: the game's .exe is refused, a real file is accepted
  await page.evaluate(() => { (window as any).__pick = "C:\\Program Files\\Puzzle Pirates\\PuzzlePirates.exe"; });
  await page.locator("#guide-body button", { hasText: "Not this one? Choose another" }).click();
  await expect(page.locator("#guide-body")).toContainText("isn't a chat log");
  await expect(page.locator("#guide-body")).toContainText("Pengybr_emerald_chat.txt"); // unchanged
  await page.evaluate((p) => { (window as any).__pick = p; }, CHAT);
  await page.locator("#guide-body button", { hasText: "Not this one? Choose another" }).click();
  await expect(page.locator("#guide-body")).toContainText("✓ Using: Pengybr_emerald_chat.txt");
  await page.click("#guide-next");
  // The game log is found by itself
  await expect(page.locator("#guide-title")).toHaveText("The game's own log");
  await expect(page.locator("#guide-body")).toContainText("✓ Found: yohoho_1796852243486.log", { timeout: 20_000 });
  await page.click("#guide-next");
  // Sign-in is optional
  await expect(page.locator("#guide-body")).toContainText("Not signed in (optional)");
  await page.click("#guide-next");
  // Docking
  await page.locator("#guide-body button", { hasText: "Right of the game" }).click();
  await expect.poll(async () => (await calls(page, "dock_to_client")).length).toBeGreaterThan(0);
  await page.click("#guide-next");
  await expect(page.locator("#guide-title")).toHaveText("You're set");
  await expect(page.locator("#guide-body")).toContainText("✓ Chat log chosen");
  await expect(page.locator("#guide-body")).toContainText("✓ Game log found");
  await expect(page.locator("#guide-body")).toContainText("✓ Docked beside the game");
  await page.click("#guide-next"); // Finish
  await expect(page.locator("#guide")).toBeHidden();
  // Not shown again on restart; can be reopened from Settings
  await page.reload();
  await page.waitForTimeout(800);
  await expect(page.locator("#guide")).toBeHidden();
  await page.click('.tabs [data-tab="settings"]');
  await page.click("#guide-btn");
  await expect(page.locator("#guide-title")).toHaveText("Welcome aboard");
  await page.click("#guide-skip");
  await expect(page.locator("#guide")).toBeHidden();
});

test("officers who are already set up never see it", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showGuide: true, files: { [CHAT]: "" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }) } });
  await page.goto("/");
  await page.waitForTimeout(800);
  await expect(page.locator("#guide")).toBeHidden();
});
