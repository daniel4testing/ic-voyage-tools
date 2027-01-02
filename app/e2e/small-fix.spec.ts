// 2.0: small fixes, newer pages for this version of the app. The native part downloads and checks them (its own tests are in
// src-tauri/fixes); here is what you see of it.
import { expect, test, type Page } from "@playwright/test";
import { fakeNative, type World } from "./fake-native";

const count = (page: Page, cmd: string) => page.evaluate((c) => (window as any).__calls.filter((x: any) => x[0] === c).length, cmd);
async function start(page: Page, world: World) {
  await fakeNative(page, world);
  await page.goto("/");
  await expect.poll(() => count(page, "fix_ready")).toBe(1); // the window says it works, once it does
}

test("a small fix that's ready is said once, with what it changes, and can be used right away", async ({ page }) => {
  await start(page, { fixWaiting: 3 });
  const banner = page.locator("#update-banner");
  await expect(banner).toContainText("A small fix is ready", { timeout: 12_000 });
  await banner.locator("summary").click();
  await expect(banner).toContainText("The Ignore box is on every item.");
  expect(await count(page, "plugin:process|restart")).toBe(0); // never by itself
  await banner.getByRole("button", { name: "Restart now" }).click();
  await expect.poll(() => count(page, "plugin:process|restart")).toBe(1);
});

test("Later leaves it for the next start, and Settings says which fix is in use", async ({ page }) => {
  await start(page, { usingFix: 2, fixWaiting: 3 });
  await page.locator("#update-later").click({ timeout: 12_000 });
  await expect(page.locator("#update-banner")).toBeHidden();
  await expect(page.locator("#app-version")).toHaveText("1.0.0, fix 2");
  await expect(page.locator("#update-status")).toHaveText("Fix 3 is ready. Barnacle uses it from the next start.");
});

test("switched off, it only looks when you ask", async ({ page }) => {
  await start(page, { settings: { ivt_small_fixes: "0" }, usingFix: 2 });
  await page.waitForTimeout(6000);
  expect(await count(page, "fix_check")).toBe(0);
  await page.evaluate(() => document.getElementById("update-check")!.click());
  await expect(page.locator("#update-status")).toHaveText("You're on the newest version (1.0.0, fix 2).");
  expect(await count(page, "fix_check")).toBe(1);
  await expect(page.locator("#small-fixes")).not.toBeChecked();
});
