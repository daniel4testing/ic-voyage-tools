// 1.5.3: Help at the top and the little ? next to features open the help site in the browser.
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
  expect(await opened(page)).toEqual(["https://helpme.ostras.net/", "https://helpme.ostras.net/"]);
});

test("each ? opens its own page and section", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.locator("#lists .qhelp").click();
  await page.click('.tabs [data-tab="settings"]');
  await page.getByRole("button", { name: "Help: Discord DMs" }).click();
  await page.getByRole("button", { name: "Help: your chat log" }).click();
  expect(await opened(page)).toEqual([
    "https://helpme.ostras.net/warnings#your-blocklists",
    "https://helpme.ostras.net/discord-dms",
    "https://helpme.ostras.net/chat-log",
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
  expect(await opened(page)).toEqual(["https://helpme.ostras.net/pillage#pay-rules"]);
});
