// 1.8: "Shoppes, coming soon" in the list of modes, its small screen, and "Remind me".
import { expect, test, type Page } from "@playwright/test";
import { SHOPPES } from "../edition.mjs";
import { PENGYBR, calls, fakeNative } from "./fake-native";
test.skip(SHOPPES, "only for a version without Barnacle for Business");

const settings = { ivt_checklist_hidden: "1" };
const snap = async (page: Page, name: string) => { if (process.env.SHOTS) { await page.waitForTimeout(300); await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); } };
async function open(page: Page) {
  await page.click("#mode-btn");
  await page.click("#mode-soon");
  await expect(page.locator("#soon")).toBeVisible();
}
/** The browser came back from Discord, signed in. */
const back = async (page: Page, joined = "joined") => {
  await expect.poll(async () => (await calls(page, "plugin:opener|open_url")).length).toBeGreaterThan(0);
  const url = await page.evaluate(() => (window as any).__calls.filter(([c]: [string]) => c === "plugin:opener|open_url").pop()[1].url as string);
  await page.evaluate(([u, j]) => (window as any).__deliver("login-callback", `state=${new URL(u).searchParams.get("state")}&token=t&joined=${j}`), [url, joined]);
  return url;
};

test("it's in the list, opens a small screen, and never changes the mode", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings });
  await page.goto("/");
  await page.click("#mode-btn");
  await expect(page.locator("#mode-soon")).toContainText("Coming soon");
  await snap(page, "soon-list");
  await page.click("#mode-soon");
  const box = page.locator("#soon");
  await expect(box).toContainText("Barnacle for Business");
  await expect.poll(() => page.locator("#soon-pic").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(300);
  await expect(page.locator("#soon-room .room-pic")).toBeVisible();
  await snap(page, "soon-screen");
  await page.keyboard.press("Shift+Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest("#soon"))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(box).toBeHidden();
  await expect(page.locator("#mode-btn")).toBeFocused();
  await expect(page.locator("#mode-btn")).toContainText("Pillage");
  expect((await calls(page, "lists_api")).filter((c) => JSON.stringify(c).includes("remind"))).toEqual([]);
  for (const width of [280, 360, 900]) {
    await page.setViewportSize({ width, height: 520 });
    await page.click("#mode-btn");
    const [name, tag] = await Promise.all([page.locator("#mode-soon b").boundingBox(), page.locator("#mode-soon .soon-tag").boundingBox()]);
    expect(tag!.x, `the label beside the name at ${width}`).toBeGreaterThanOrEqual(name!.x + 50);
    await page.click("#mode-soon");
    expect(await page.locator("#soon .modal-box").evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(0);
    await page.keyboard.press("Escape");
  }
});

test("Remind me signs in, asks, and can be taken back", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings });
  await page.goto("/");
  await open(page);
  const part = page.locator("#soon-remind");
  await expect(part.getByLabel("Join the Barnacle Discord server")).toBeChecked();
  await part.getByRole("button", { name: "Remind me" }).click();
  await expect(part).toContainText("Waiting for Discord");
  expect(await back(page)).toContain("join=1");
  await expect(part).toContainText("You're on the list");
  await snap(page, "soon-on");
  await page.click("#soon-close");
  await open(page);
  await expect(part).toContainText("You're on the list");
  await part.getByRole("button", { name: "Don't remind me" }).click();
  await expect(part.getByRole("button", { name: "Remind me", exact: true })).toBeVisible();
  await expect(part.locator("input")).toHaveCount(0); // signed in now
});

test("closed DMs, no internet and an ended sign-in all say what to do", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], signedIn: true, settings });
  await page.goto("/");
  await page.evaluate(() => { (window as any).__dmClosed = true; });
  await open(page);
  const part = page.locator("#soon-remind"), go = part.getByRole("button", { name: "Remind me" });
  await go.click();
  await expect(part).toContainText("didn't let the bot");
  await snap(page, "soon-closed");
  await page.evaluate(() => { (window as any).__dmClosed = false; (window as any).__remindDown = true; });
  await part.getByRole("button", { name: "Try again" }).click();
  await expect(part).toContainText("Check your internet");
  await page.evaluate(() => { (window as any).__remindDown = false; (window as any).__endedToken = "test-token"; });
  await part.locator("button.primary").click();
  await expect(part).toContainText("sign-in has ended");
  await part.locator("button.primary").click();
  await back(page, "already");
  await expect(part).toContainText("You're on the list");
});
