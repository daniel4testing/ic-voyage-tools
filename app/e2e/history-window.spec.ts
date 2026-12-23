// The full history window: thousands of pillages, filters, one pillage's battles, and the main window leaving it alone.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";
import { seedPillages } from "./history-seed";

const WHO = "pengybr@emerald";

test("5,000 pillages: shows a page at a time, filters, and opens one", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 800 });
  await page.goto("/history.html");
  await page.evaluate((who) => localStorage.setItem("ivt_history_window", who), WHO);
  await page.evaluate(seedPillages, { count: 5000, who: WHO });
  await page.evaluate(seedPillages, { count: 3, who: "tange@emerald" }); // another pirate's: never mixed in
  await page.reload();
  await page.click('[data-days=""]');
  await expect(page.locator("#kpis div").last()).toContainText("5,000");
  await expect(page.locator("#rows > tr")).toHaveCount(50);
  await expect(page.locator("#chart rect")).not.toHaveCount(0);
  expect(await page.locator("#chart rect").count()).toBeLessThanOrEqual(60);
  await page.click("#more");
  await expect(page.locator("#rows > tr")).toHaveCount(100);
  await page.locator("#rows button").nth(1).click();
  await expect(page.locator(".det h3").first()).toHaveText("Battles");
  await expect(page.locator(".det h3")).toHaveCount(2);
  await page.selectOption("#ship", "Sloop");
  await expect(page.locator("#by-ship tbody tr")).toHaveCount(1);
  await expect(page.locator("#rows > tr:not(.det) td:nth-child(3)").first()).toHaveText("Sloop");
  if (process.env.OUT) { await page.selectOption("#ship", ""); await page.click('[data-days="30"]'); await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.OUT}/window.png`, fullPage: true }); }
});

test("the main window only opens it: no database until a pillage ends", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], files: {} });
  await page.addInitScript(() => {
    const open = indexedDB.open.bind(indexedDB);
    (window as any).__dbOpens = 0;
    indexedDB.open = (...a) => { (window as any).__dbOpens++; return open(...a); };
  });
  await page.goto("/");
  await page.waitForTimeout(800);
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#view-history");
  await page.click("#history-full");
  expect(await calls(page, "open_history_window")).toHaveLength(1);
  expect(await page.evaluate(() => localStorage.getItem("ivt_history_window"))).toBe(WHO);
  expect(await page.evaluate(() => (window as any).__dbOpens)).toBe(0);
});

test("a pillage that ends is saved in detail and shows in the open window", async ({ context }) => {
  const P = "C:\\logs\\Pengybr_emerald_x";
  const main = await context.newPage();
  await fakeNative(main, { windows: [PENGYBR], files: { [P]: "[19:00:00] Going aboard the Hot Carp...\n" }, settings: { ivt_log_paths: JSON.stringify({ [WHO]: P }) } });
  await main.goto("/");
  await main.waitForTimeout(1200);
  await main.click('.tabs [data-tab="pillage"]');
  await main.click("#view-history");
  await main.click("#history-full");
  const win = await context.newPage();
  await win.goto("/history.html");
  await expect(win.locator("#whose")).toContainText("Pengybr on Emerald");
  await expect(win.locator("#nothing")).toBeVisible();
  await append(main, P, "[20:00:05] This vessel is now Pillaging, Average Brigands.\n[20:05:00] You intercepted the War Frigate 'One'!\n[20:08:00] The victors plundered 50,000 pieces of eight and 10 units of goods from the defeated vessel.\n" +
    "[20:08:00] Ye received 1000 pieces of eight as your initial cut of the booty!\n[21:00:00] Pengybr is dividing the booty.\n[21:00:10] The booty has been divided!\n");
  await expect(win.locator("#rows > tr")).toHaveCount(1);
  await expect(win.locator("#rows > tr")).toContainText("50,000");
});
