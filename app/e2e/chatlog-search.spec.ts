// Finding the chat log by itself: "<Pirate>_<ocean>_<any name>" in the usual folders, with choosing
// the file by hand as the fallback, and how to turn chat logging on when there's none yet.
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

const HOME = "C:\\Users\\Peng\\";

test("no chat log yet: the guide shows how to turn it on, then finds it as soon as it exists", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { windows: [PENGYBR], showGuide: true, files: { [`${HOME}notes.txt`]: "hello" } });
  await page.goto("/");
  await page.clock.runFor(1500);
  await page.click("#guide-next");
  await page.click("#guide-next");
  await expect(page.locator("#guide-title")).toHaveText("Your chat log");
  await expect(page.locator("#guide-body")).toContainText("No chat log found for Pengybr yet");
  await expect(page.locator("#guide-body")).toContainText("Ye › Options › Chat");
  await expect(page.locator("#guide-body button", { hasText: "Check again" })).toBeVisible();
  await expect(page.locator("#guide-body button", { hasText: "Choose the file myself" })).toBeVisible();
  // The officer turns chat logging on in the game, naming the file anything: found on the next check
  await page.evaluate((p) => { (window as any).__files[p] = ""; }, `${HOME}Pengybr_emerald_peng`);
  await page.clock.runFor(11_000);
  await expect(page.locator("#guide-body")).toContainText("✓ Found: Pengybr_emerald_peng (in your user folder)");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_log_paths") ?? "{}")["pengybr@emerald"])).toBe(`${HOME}Pengybr_emerald_peng`);
});

test("Check again finds it straight away", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showGuide: true });
  await page.goto("/");
  await page.click("#guide-next");
  await page.click("#guide-next");
  await expect(page.locator("#guide-body")).toContainText("No chat log found for Pengybr yet");
  await page.evaluate((p) => { (window as any).__files[p] = "[21:00:00] Hello\n"; }, `${HOME}Documents\\Pengybr_emerald_mylog.txt`);
  await page.locator("#guide-body button", { hasText: "Check again" }).click();
  await expect(page.locator("#guide-body")).toContainText("✓ Found: Pengybr_emerald_mylog.txt (in Documents)");
});

test("game not open yet: waits for it, and choosing by hand works", async ({ page }) => {
  const chat = `${HOME}Pengybr_emerald_peng`;
  await fakeNative(page, { windows: [], showGuide: true, files: { [chat]: "[21:00:00] Hello\n" } });
  await page.goto("/");
  await page.click("#guide-next");
  await page.click("#guide-next");
  await page.locator("#guide-body button", { hasText: "That's not me" }).click(); // 1.8 offers the log it found first
  await expect(page.locator("#guide-body")).toContainText("Waiting for the game");
  await page.evaluate((p) => { (window as any).__pick = p; }, chat);
  await page.locator("#guide-body button", { hasText: "Choose the file myself" }).click();
  await expect(page.locator("#guide-body")).toContainText("✓ Using: Pengybr_emerald_peng");
});

test("a file named like a chat log that isn't one is skipped; the newest real one wins", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showGuide: true, files: {
    [`${HOME}Pengybr_emerald_backup.zip`]: "PK\u0003\u0004 binary",
    [`${HOME}Pengybr_emerald_notes`]: "just some notes I wrote\nnot a log\n",
    [`${HOME}Documents\\Pengybr_emerald_chat`]: "[21:00:00] Hello\n",
    [`${HOME}Tangbarrel_emerald_chat`]: "[21:00:00] Another pirate\n" } });
  await page.goto("/");
  await page.click("#guide-next");
  await page.click("#guide-next");
  await expect(page.locator("#guide-body")).toContainText("✓ Found: Pengybr_emerald_chat (in Documents)");
});

test("Settings › Chat log › Find it for me", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await page.click("#log-find");
  await expect(page.locator("#log-find-msg")).toContainText("No chat log for Pengybr");
  await page.evaluate((p) => { (window as any).__files[p] = ""; }, `${HOME}Pengybr_emerald_peng`);
  await page.click("#log-find");
  await expect(page.locator("#log-find-msg")).toHaveText("Found it in your user folder.");
  await expect(page.locator("#log")).toContainText("Pengybr_emerald_peng");
});
