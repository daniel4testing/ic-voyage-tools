// 1.6.0: Barney in the header. He blinks unless "Animate Barney" is off, his eyes pop on a
// blocklist warning, and he steps aside in very narrow windows.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const base = {
  windows: [PENGYBR],
  signedIn: true,
  blocklist: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Stole" }],
  files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }) },
};
const eyeAnimation = (page: import("@playwright/test").Page) =>
  page.locator("header.bar .barney .bn-eye").first().evaluate((e) => getComputedStyle(e).animationName);

test("Barney shows in the header and blinks", async ({ page }) => {
  await fakeNative(page, base);
  await page.setViewportSize({ width: 420, height: 800 });
  await page.goto("/");
  await expect(page.locator("header.bar .barney")).toBeVisible();
  expect(await eyeAnimation(page)).toBe("bn-blink");
  await expect(page).toHaveTitle("Barnacle");
});

test("his eyes pop on a blocklist warning, then calm down", async ({ page }) => {
  await fakeNative(page, base);
  await page.goto("/");
  await page.waitForTimeout(1500); // let the app read the log first, so this line is new, not catch-up
  await append(page, CHAT, "[19:06:00] Grimbilge has come aboard.\n");
  await expect(page.locator("body")).toHaveClass(/barney-alarm/);
  expect(await eyeAnimation(page)).toBe("bn-alarm");
  await expect(page.locator("body")).not.toHaveClass(/barney-alarm/, { timeout: 6000 });
});

test("Animate Barney off: he sits still, and still looks alarmed on a warning", async ({ page }) => {
  await fakeNative(page, base);
  await page.goto("/");
  await page.click("[data-tab=settings]");
  await page.locator("#animate-barney").uncheck();
  await expect(page.locator("body")).toHaveClass(/barney-still/);
  expect(await eyeAnimation(page)).toBe("none");
  await page.waitForTimeout(1500); // let the app read the log first, so this line is new, not catch-up
  await append(page, CHAT, "[19:06:00] Grimbilge has come aboard.\n");
  await expect(page.locator("body")).toHaveClass(/barney-alarm/);
  expect(await eyeAnimation(page)).toBe("none");
  const scale = await page.locator("header.bar .barney .bn-eye").first().evaluate((e) => getComputedStyle(e).transform);
  expect(scale).not.toBe("none");
  // The choice is kept for next time.
  await page.reload();
  await expect(page.locator("body")).toHaveClass(/barney-still/);
});

test("very narrow windows: Barney steps aside, nothing runs past the edge", async ({ page }) => {
  await fakeNative(page, base);
  for (const width of [280, 300, 320, 340]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await expect(page.locator("header.bar .barney")).toBeVisible({ visible: width > 320 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test("header Barney's eyes are never cut by the top of the window, narrow or wide (9.18)", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  for (const width of [300, 360, 430, 720]) {
    await page.setViewportSize({ width, height: 600 });
    await page.goto("/");
    await page.waitForTimeout(800);
    const eyeTop = await page.evaluate(() => document.querySelector("header.bar .barney .bn-eye")!.getBoundingClientRect().top);
    expect(eyeTop, `width ${width}`).toBeGreaterThanOrEqual(0);
  }
});
