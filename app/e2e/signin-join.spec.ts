// 1.6.0: "Join the Barnacle Discord server" at sign-in, so the bot can send Discord DMs to anyone.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, calls, fakeNative } from "./fake-native";

const opened = async (page: Page) => (await calls(page, "plugin:opener|open_url")).map((a: any) => String(a.url)).filter((u) => u.includes("/auth/app"));
async function finishSignIn(page: Page, extra: string) {
  await expect.poll(async () => (await opened(page)).length).toBe(1);
  const state = new URL((await opened(page))[0]).searchParams.get("state");
  await page.evaluate((q) => (window as any).__deliver("login-callback", q), `token=test-token&state=${state}${extra}`);
}

test("ticked by default: sign-in asks to join, and says when it worked", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await expect(page.locator("#signin-join")).toBeChecked();
  await page.click("#signin-btn");
  await finishSignIn(page, "&joined=joined");
  expect((await opened(page))[0]).toContain("join=1");
  await expect(page.locator("#lists-msg")).toContainText("joined the Barnacle Discord server");
});

test("unticked: no join asked", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await page.locator("#signin-join").uncheck();
  await page.click("#signin-btn");
  await finishSignIn(page, "");
  expect((await opened(page))[0]).not.toContain("join=1");
  await expect(page.locator("#lists-msg")).not.toContainText("Barnacle Discord server");
});

test("Discord refused the join: signed in, with a hint", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await page.click("#signin-btn");
  await finishSignIn(page, "&joined=failed");
  await expect(page.locator("#lists-msg")).toContainText("didn't let us add you");
  expect(await page.evaluate(() => localStorage.getItem("ivt_token"))).toBe("test-token");
});
