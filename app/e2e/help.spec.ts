// 1.5.3 (1.6.0: the help index moved to /help): Help at the top and the little ? next to features open the help site in the browser.
import { expect, test } from "@playwright/test";
import { PENGYBR, calls, fakeNative } from "./fake-native";

const world = { windows: [PENGYBR], signedIn: true, settings: { ivt_checklist_hidden: "1" } };
const opened = async (page: any) => (await calls(page, "plugin:opener|open_url")).map((a: any) => a.url);

test("Help at the top opens the help home", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.click("#top-help");
  await page.click('.tabs [data-tab="settings"]');
  await page.click("#help-btn");
  expect(await opened(page)).toEqual(["https://barnacle.here/help", "https://barnacle.here/help"]);
});

test("each ? opens its own page and section", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.locator("#lists .qhelp").click();
  await page.click('.tabs [data-tab="settings"]');
  await page.getByRole("button", { name: "Help: Discord DMs" }).click();
  await page.getByRole("button", { name: "Help: your chat log" }).click();
  expect(await opened(page)).toEqual([
    "https://barnacle.here/warnings#your-blocklists",
    "https://barnacle.here/discord-dms",
    "https://barnacle.here/chat-log",
  ]);
});

test("the ? on Pay rules opens help without opening or closing the rules", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.click('.tabs [data-tab="pillage"]');
  const rules = page.locator("#rules");
  const before = await rules.evaluate((d: HTMLDetailsElement) => d.open);
  await page.getByRole("button", { name: "Help: pay rules" }).click();
  expect(await rules.evaluate((d: HTMLDetailsElement) => d.open)).toBe(before);
  expect(await opened(page)).toEqual(["https://barnacle.here/pillage#pay-rules"]);
});
