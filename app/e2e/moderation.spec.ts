// 1.6.0: shared lists under the terms of use: the fair-use line, reporting a list, and a banned account.
import { expect, test } from "@playwright/test";
import { PENGYBR, calls, fakeNative, type FakeList } from "./fake-native";

const icList: FakeList = { id: "L1", name: "IC blocklist", owner: "Primer", role: "member", showReasons: true, invite: "https://lists.example/l/ICxxxxxxxx", joined: true, version: 1,
  entries: [{ pirate: "Bilgesnout", ocean: "Emerald", reason: "Left the pillage early" }], members: [] } as any;
const base = { windows: [PENGYBR], signedIn: true, sharedLists: [icList], settings: { ivt_checklist_hidden: "1" } };
const openList = async (page: import("@playwright/test").Page, id: string) => {
  await page.click("#lists-manage-btn");
  await page.selectOption("#lm-list", id);
};

test("sharing your list shows the fair-use line, linking the terms", async ({ page }) => {
  await fakeNative(page, base);
  await page.goto("/");
  await openList(page, "my");
  await expect(page.locator("#lm-share .fair-use")).toContainText("they don't call people out");
  await page.locator("#lm-share .fair-use button").click();
  expect((await calls(page, "plugin:opener|open_url")).some((a: any) => a.url.endsWith("/terms"))).toBe(true);
});

test("a member reports a shared list, once", async ({ page }) => {
  await fakeNative(page, base);
  await page.goto("/");
  await openList(page, "L1");
  await expect(page.locator("#report-box")).toBeHidden();
  await page.getByRole("button", { name: "Report this list" }).click();
  await expect(page.locator("#report-note")).toBeFocused();
  await page.fill("#report-note", "The reasons insult people");
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.locator("#lists-msg")).toHaveText("Thanks. The report was sent for review.");
  expect(await page.evaluate(() => (window as any).__reports)).toEqual([{ id: "L1", note: "The reasons insult people" }]);
  await page.getByRole("button", { name: "Report this list" }).click();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.locator("#lists-msg")).toContainText("already reported");
});

test("a banned account: signed out with a clear reason, and every list stays on this PC", async ({ page }) => {
  await fakeNative(page, base);
  await page.goto("/");
  await page.waitForTimeout(800);
  const before = await page.evaluate(() => localStorage.getItem("ivt_joined"));
  await page.evaluate(() => { (window as any).__banned = true; });
  await page.evaluate(() => window.dispatchEvent(new Event("focus"))); // a list check
  await page.waitForTimeout(400);
  await page.reload(); // and on the next start
  await page.evaluate(() => { (window as any).__banned = true; });
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => localStorage.getItem("ivt_token"))).toBeNull();
  await expect(page.getByText("blocked from Barnacle's online features").first()).toBeVisible();
  await openList(page, "my").catch(() => {});
  expect(await page.evaluate(() => localStorage.getItem("ivt_joined"))).toBe(before); // nothing dropped
});
