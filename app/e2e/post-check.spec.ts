// 1.7: a double click on a Post button posts once, and "Posted" is only said once the chat log shows the line.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const typed = (page: Page): Promise<any[]> => page.evaluate(() => (window as any).__typed ?? []);
const status = (page: Page) => page.locator("#post-status");

async function open(page: Page, withLog = true) {
  await fakeNative(page, { windows: [PENGYBR], files: withLog ? { [CHAT]: "" } : {}, settings: { ivt_checklist_hidden: "1", ivt_auto_tabs: "off",
    ...(withLog ? { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }) } : {}) } });
  await page.addInitScript(() => { (window as any).__typingMs = 300; });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="damage"]');
}

test("a double click posts once, and Posted waits for the chat log", async ({ page }) => {
  await open(page);
  await page.locator("#post-btn").dblclick();
  await expect(status(page)).toHaveText("Posting…");
  await expect.poll(async () => (await typed(page))[0]?.end ?? 0).toBeGreaterThan(0);
  await expect(page.locator("#post-btn")).toBeDisabled();
  await expect(status(page)).toHaveText("Posting…"); // typed, but not seen in the chat yet
  const text = (await typed(page))[0].command.text;
  await append(page, CHAT, `[21:00:00] Tangbarrel says, "${text}"\n`); // someone else's
  await page.waitForTimeout(1500);
  await expect(status(page)).toHaveText("Posting…");
  await append(page, CHAT, `[21:00:01] Pengybr says, "${text}"\n`);
  await expect(status(page)).toHaveText(/^Posted at \d\d:\d\d:\d\d\.$/);
  await expect(page.locator("#post-btn")).toBeEnabled();
  expect((await typed(page)).length).toBe(1);
});

test("a post that never shows in the chat log isn't called Posted", async ({ page }) => {
  await open(page);
  await page.click("#post-btn");
  await expect(status(page)).toHaveText(/^Typed at .* but it didn't show in the chat log\. Check the game's chat\.$/, { timeout: 15_000 });
  await expect(page.locator("#post-btn")).toBeEnabled();
});

test("without a chat log, it says it can't check", async ({ page }) => {
  await open(page, false);
  await page.click("#post-btn");
  await expect(status(page)).toHaveText(/^Typed at .* Barnacle can't read the chat log/);
});
