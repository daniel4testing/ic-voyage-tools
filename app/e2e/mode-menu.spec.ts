// The one button in the top bar that says which mode is on, and the list of modes it opens.
import { expect, test } from "@playwright/test";
import { SHOPPES } from "../edition.mjs";
import { PENGYBR, fakeNative, toMode } from "./fake-native";
import { seedShoppes } from "./shoppe-world";

test("one button shows the mode, and its list switches it", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await page.evaluate(seedShoppes);
  await page.reload();
  const btn = page.locator("#mode-btn"), menu = page.locator("#mode-menu");
  await expect(btn).toContainText("Pillage");
  // Pictures are for the list, not for the two buttons
  const drawn = (sel: string) => page.locator(sel).evaluate((e) => getComputedStyle(e, "::before").content);
  expect([await drawn("#mode-btn"), await drawn("#you-btn")]).toEqual(["none", "none"]);
  expect(await drawn("#mode-smh")).not.toBe("none");
  await expect(menu).toBeHidden();
  if (SHOPPES) await expect(page.locator("#mode-dot")).toBeVisible(); // a shoppe needs something, also while the list is closed
  await btn.click();
  await expect(menu.getByRole("menuitemradio")).toHaveCount(SHOPPES ? 3 : 2);
  await expect(menu.getByRole("menuitem")).toHaveCount(SHOPPES ? 0 : 1); // Shoppes, coming soon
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
  if (SHOPPES) {
    await toMode(page, "shoppes");
    await expect(btn).toContainText("Shoppes");
    await expect(menu).toBeHidden();
    await expect(page.locator('[data-tab="shoppes"]')).toBeVisible();
  }
  for (const width of [280, 360, 900]) for (const mode of [...(SHOPPES ? ["shoppes"] as const : []), "pillage", "smh"] as const) {
    await page.setViewportSize({ width, height: 520 });
    await toMode(page, mode);
    // The button stays inside the bar, with room above and below it
    const [bar, box] = await Promise.all([page.locator("header.bar").boundingBox(), btn.boundingBox()]);
    expect(box!.y - bar!.y, `${mode} at ${width}: above`).toBeGreaterThanOrEqual(5);
    expect(bar!.y + bar!.height - box!.y - box!.height, `${mode} at ${width}: below`).toBeGreaterThanOrEqual(5);
    await expect.poll(() => page.locator("#who").evaluate((e) => e.scrollWidth <= e.clientWidth), `${mode} at ${width}: the whole name`).toBe(true); // fitted right after the new size is drawn
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu-${mode}-${width}.png` });
    await btn.click();
    const list = (await menu.boundingBox())!;
    expect(list.x + list.width).toBeLessThanOrEqual(width);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu-${mode}-${width}-open.png` });
    await page.keyboard.press("Escape");
  }
});

test("your page and your full history open from the pirate's name, in every mode", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  const btn = page.locator("#you-btn"), menu = page.locator("#you-menu"), opened = (cmd: string) => page.evaluate((c) => (window as any).__calls.filter(([x]: [string]) => x === c).length, cmd);
  await expect(btn).toHaveText("PengybrYou"); // "You" is only shown without a name
  await expect(btn.locator(".you-word")).toBeHidden();
  let n = 0;
  for (const mode of ["pillage", "smh", ...(SHOPPES ? ["shoppes"] as const : [])] as const) {
    await toMode(page, mode);
    n++;
    await btn.click(); await menu.getByRole("menuitem", { name: "My page" }).click();
    await expect.poll(() => opened("open_page_window")).toBe(n);
    await btn.click(); await menu.getByRole("menuitem", { name: "Full history" }).click();
    await expect.poll(() => opened("open_history_window")).toBe(n);
    await expect(menu).toBeHidden();
  }
  for (const width of [280, 360, 900]) {
    await page.setViewportSize({ width, height: 520 });
    await btn.click();
    const list = (await menu.boundingBox())!;
    expect(list.x).toBeGreaterThanOrEqual(0);
    expect(list.x + list.width).toBeLessThanOrEqual(width);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/you-${width}.png` });
    await page.locator("#mode-btn").click(); // one list at a time
    await expect(menu).toBeHidden();
    await page.keyboard.press("Escape");
  }
});

test("without a game open the button says You", async ({ page }) => {
  await fakeNative(page, { windows: [], settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  const btn = page.locator("#you-btn"), menu = page.locator("#you-menu");
  await expect(btn.locator(".you-word")).toBeVisible();
  await btn.click();
  await expect(menu).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/you-none.png` });
});
