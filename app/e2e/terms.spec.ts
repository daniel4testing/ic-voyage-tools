// 1.6.0: the terms of use, on first run and whenever they change.
import { expect, test } from "@playwright/test";
import { PENGYBR, calls, fakeNative } from "./fake-native";

test("first run: the terms come up; I agree closes them for good", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showTerms: true });
  await page.goto("/");
  await expect(page.locator("#terms")).toBeVisible();
  await expect(page.locator("#terms-yes")).toBeFocused();
  await page.click("#terms-yes");
  await expect(page.locator("#terms")).toBeHidden();
  await page.reload();
  await page.waitForTimeout(500);
  await expect(page.locator("#terms")).toBeHidden();
});

test("accepted an older version: asked again", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showTerms: true, settings: { ivt_terms_version: "0" } });
  await page.goto("/");
  await expect(page.locator("#terms")).toBeVisible();
});

test("the links open the full terms and the privacy notes; I don't agree closes the app", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showTerms: true });
  await page.goto("/");
  await page.click("#terms-read");
  await page.click("#terms-privacy");
  const opened = (await calls(page, "plugin:opener|open_url")).map((a: any) => a.url);
  expect(opened.some((u: string) => u.endsWith("/terms"))).toBe(true);
  expect(opened.some((u: string) => u.endsWith("/privacy"))).toBe(true);
  await page.click("#terms-no");
  await expect.poll(() => calls(page, "plugin:process|exit").then((c) => c.length)).toBe(1);
});

test("nothing is typed into the game before the terms are accepted", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showTerms: true });
  await page.goto("/");
  await page.evaluate(() => document.getElementById("terms")!.hidden = true); // even if the screen were got around
  await page.click("[data-tab=damage]");
  await page.locator("#post-btn").click().catch(() => {});
  await page.waitForTimeout(500);
  expect(await calls(page, "game_command")).toEqual([]);
});
