// 1.6.0: Barney moments (header reactions, docking, dozing on empty lists), the greedy auto-post
// tickbox, and the "What's coming in 2.0" links.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const start = "[00:00:00] Going aboard the Hot Carp...\n[00:00:05] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n";
const won = (t: string) => `[${t}] You intercepted the War Frigate 'One'!\n[${t}] The victors plundered 50,000 pieces of eight and 10 units of goods from the defeated vessel.\n[${t}] Ye received 1000 pieces of eight as your initial cut of the booty!\n`;
const world = (extra: Record<string, string> = {}, file = start) => ({
  windows: [PENGYBR], files: { [CHAT]: file },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ...extra },
});

test("a battle won: header Barney cheers over the content, then he's back", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, won("00:08:00"));
  await expect(page.locator("header.bar .bn-hdr-react.bn-cheer")).toBeVisible();
  await expect(page.locator("header.bar .barney")).toBeHidden();
  await expect(page.locator("header.bar .bn-hdr-react")).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator("header.bar .barney")).toBeVisible();
});

test("battles already in the log when the app starts don't make him react", async ({ page }) => {
  await fakeNative(page, world({}, start + won("00:08:00")));
  await page.goto("/");
  await page.waitForTimeout(1500);
  await expect(page.locator("header.bar .bn-hdr-react")).toHaveCount(0);
});

test("Animate Barney off: no reaction", async ({ page }) => {
  await fakeNative(page, world({ ivt_animate_barney: "off" }));
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, won("00:08:00"));
  await page.waitForTimeout(600);
  await expect(page.locator("header.bar .bn-hdr-react")).toHaveCount(0);
});

test("docking: a double take with the click", async ({ page }) => {
  await fakeNative(page, world({ ivt_dock: "left" }));
  await page.goto("/");
  await expect(page.locator("body")).toHaveClass(/bn-m-dock/);
  await expect(page.locator("body")).not.toHaveClass(/bn-m-dock/, { timeout: 3000 });
});

test("empty lists show a dozing Barney and keep their text", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  await page.click('.tabs [data-tab="pillage"]');
  await expect(page.locator("#no-greedies .bn-doze svg")).toBeVisible();
  await expect(page.locator("#no-greedies")).toHaveText("No greedy hits yet.");
});

test("greedy auto-post is a tickbox, above the manual buttons", async ({ page }) => {
  await fakeNative(page, world({ ivt_greedy_post: "auto" }));
  await page.goto("/");
  await page.click('.tabs [data-tab="pillage"]');
  const box = page.locator("#greedy-post");
  await expect(box).toBeChecked();
  await box.uncheck();
  expect(await page.evaluate(() => localStorage.getItem("ivt_greedy_post"))).toBe("off");
  const top = async (sel: string) => (await page.locator(sel).boundingBox())!.y;
  expect(await top(".greedy-auto")).toBeLessThan(await top(".greedy-now"));
  expect(await top(".greedy-now")).toBeLessThan(await top("#greedy-battle-btn"));
});

test("the Settings link opens the roadmap", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  await page.click("[data-tab=settings]");
  await page.click("#roadmap-btn");
  expect((await calls(page, "plugin:opener|open_url")).map((a: any) => String(a.url)).filter((u) => u.endsWith("/roadmap")).length).toBe(1);
});
  await page.goto("/");
  await page.click("#mode-more");
  await expect(page.locator("#mode-pillage")).toHaveClass(/on/); // the mode didn't change
  await page.click("[data-tab=settings]");
  await page.click("#roadmap-btn");
  const urls = (await calls(page, "plugin:opener|open_url")).map((a: any) => String(a.url));
  expect(urls.filter((u) => u.endsWith("/roadmap")).length).toBe(2);
  await page.setViewportSize({ width: 500, height: 800 });
  await expect(page.locator("#mode-more")).toBeHidden();
});
