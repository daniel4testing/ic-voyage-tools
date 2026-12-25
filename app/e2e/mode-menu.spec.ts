// The one button in the top bar that says which mode is on, and the list of modes it opens.
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative, toMode } from "./fake-native";
import { seedShoppes } from "./shoppe-world";

test("one button shows the mode, and its list switches it", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await page.evaluate(seedShoppes);
  await page.reload();
  const btn = page.locator("#mode-btn"), menu = page.locator("#mode-menu");
  await expect(btn).toContainText("Pillage");
  await expect(menu).toBeHidden();
  await expect(page.locator("#mode-dot")).toBeVisible(); // a shoppe needs something, also while the list is closed
  await btn.click();
  await expect(menu.getByRole("menuitemradio")).toHaveCount(3);
  await expect(page.locator("#mode-pillage")).toHaveAttribute("aria-checked", "true");
  // Keys, Escape, and a click somewhere else
  await expect(page.locator("#mode-pillage")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#mode-smh")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(btn).toBeFocused();
  await btn.click();
  await page.mouse.click(180, 500);
  await expect(menu).toBeHidden();
  await toMode(page, "shoppes");
  await expect(btn).toContainText("Shoppes");
  await expect(menu).toBeHidden();
  await expect(page.locator('[data-tab="shoppes"]')).toBeVisible();
  for (const width of [280, 360, 900]) for (const mode of ["shoppes", "pillage", "smh"] as const) {
    await page.setViewportSize({ width, height: 520 });
    await toMode(page, mode);
    // The button stays inside the bar, with room above and below it
    const [bar, box] = await Promise.all([page.locator("header.bar").boundingBox(), btn.boundingBox()]);
    expect(box!.y - bar!.y, `${mode} at ${width}: above`).toBeGreaterThanOrEqual(5);
    expect(bar!.y + bar!.height - box!.y - box!.height, `${mode} at ${width}: below`).toBeGreaterThanOrEqual(5);
    expect(await page.locator("#who").evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu-${mode}-${width}.png` });
    await btn.click();
    const list = (await menu.boundingBox())!;
    expect(list.x + list.width).toBeLessThanOrEqual(width);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu-${mode}-${width}-open.png` });
    await page.keyboard.press("Escape");
  }
});
