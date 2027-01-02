// 1.6.0: Barney's coffee notes on the Warnings tab: when due, never with a warning, Maybe later / Buy,
// and the switch in Settings. The dates are kept with the settings (ivt_coffee).
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const DAY = 86_400_000;
const due = () => JSON.stringify({ firstRun: Date.now() - 4 * DAY, nextAt: Date.now() - 1000, shown: 0, off: false });
const world = (coffee?: string, extra: Record<string, unknown> = {}) => ({
  windows: [PENGYBR], files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ...(coffee ? { ivt_coffee: coffee } : {}) }, ...extra });
const state = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_coffee")!));

test("a fresh install waits: no note on day one, and the 3-day wait is saved with the settings", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  await page.waitForTimeout(1200);
  await expect(page.locator("#coffee-card")).toBeHidden();
  const s = await state(page);
  expect(s.shown).toBe(0);
  expect(Math.round((s.nextAt - s.firstRun) / DAY)).toBe(3);
});

test("when due: hungry Barney first; Maybe later hides it for 15 days and the next note is the sad one", async ({ page }) => {
  await fakeNative(page, world(due()));
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click("[data-tab=warnings]");
  const card = page.locator("#coffee-card");
  await expect(card).toBeVisible();
  await expect(card.locator("svg.bn-hungry")).toBeVisible();
  await expect(page.locator("#coffee-text")).toContainText("three days");
  await expect(card.getByRole("button")).toHaveText(["Buy Barney a coffee", "Maybe later"]); // no "don't ask again" on the card
  await page.click("#coffee-later");
  await expect(card).toBeHidden();
  const s = await state(page);
  expect(s.shown).toBe(1);
  expect(Math.round((s.nextAt - Date.now()) / DAY)).toBe(15);
});

test("Buy Barney a coffee opens the page in the browser and rests 90 days", async ({ page }) => {
  await fakeNative(page, world(due()));
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click("[data-tab=warnings]");
  await page.click("#coffee-buy");
  await expect(page.locator("#coffee-card")).toBeHidden();
  const urls = (await calls(page, "plugin:opener|open_url")).map((a: any) => a.url);
  expect(urls).toContain("https://buymeacoffee.com/barnacledev");
  expect(Math.round(((await state(page)).nextAt - Date.now()) / DAY)).toBe(90);
});

test("never next to a real warning: a blocklisted pirate boarding hides the note", async ({ page }) => {
  await fakeNative(page, world(due(), { blocklist: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Stole from the hold." }] }));
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click("[data-tab=warnings]");
  await expect(page.locator("#coffee-card")).toBeVisible();
  await append(page, CHAT, "[21:01:00] Grimbilge has come aboard.\n");
  await expect(page.locator("#alerts li")).toHaveCount(1);
  await expect(page.locator("#coffee-card")).toBeHidden();
});

test("the switch in Settings turns the notes off and on; the Settings button opens the page", async ({ page }) => {
  await fakeNative(page, world(due()));
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click("[data-tab=settings]");
  await page.uncheck("#coffee-notes");
  expect((await state(page)).off).toBe(true);
  await page.click("[data-tab=warnings]");
  await expect(page.locator("#coffee-card")).toBeHidden();
  await page.click("[data-tab=settings]");
  await page.check("#coffee-notes");
  await page.click("#support-btn");
  expect((await calls(page, "plugin:opener|open_url")).map((a: any) => a.url)).toContain("https://buymeacoffee.com/barnacledev");
  await page.click("[data-tab=warnings]");
  await expect(page.locator("#coffee-card")).toBeVisible();
});
