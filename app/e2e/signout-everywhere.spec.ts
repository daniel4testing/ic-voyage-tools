// Settings › Account › Sign out everywhere (1.7, security audit L3).
import { expect, test } from "@playwright/test";
import { PENGYBR, calls, fakeNative } from "./fake-native";

const open = async (page: any) => {
  await fakeNative(page, { windows: [PENGYBR], signedIn: true });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('[data-tab="settings"]');
};
const asked = async (page: any) => (await calls(page, "lists_api")).filter((c: any) => c.path === "/api/signout-everywhere").length;

test("tells the server, then signs out here too", async ({ page }) => {
  await open(page);
  await page.click("#signout-all-btn");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("ivt_token"))).toBeNull();
  expect(await asked(page)).toBe(1);
  await page.click('[data-tab="settings"]');
  await expect(page.locator("#signout-all-btn")).toBeHidden();
  await expect(page.locator("#account")).toHaveText("Not signed in");
});

test("if the server can't do it, you stay signed in and it says so", async ({ page }) => {
  await open(page);
  await page.evaluate(() => { (window as any).__signoutDown = true; });
  await page.click("#signout-all-btn");
  await expect(page.locator("#signout-msg")).toContainText("You're still signed in everywhere.");
  await expect(page.locator("#signout-all-btn")).toBeVisible();
});
