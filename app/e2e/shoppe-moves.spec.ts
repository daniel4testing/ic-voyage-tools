// Goods moved from one shoppe to another on a ship (2.0): the profit goes to the shoppe that sent them, unless it's switched off.
import { expect, test, type Page } from "@playwright/test";
import { fakeNative } from "./fake-native";
import { seedMoves, seedShoppes } from "./shoppe-world";

const card = (page: Page, title: string) => page.locator(".hp", { has: page.locator("h2", { hasText: title }) });
const ledger = async (page: Page, id: string) => { await page.locator(".bz-nav [data-page=shoppes]").click(); await page.locator(`[data-k="open:${id}"]`).click(); await page.locator('[data-k="tab:ledger"]').click(); };
const profit = (page: Page) => page.locator(".hk.ledger > div").first().locator("b");

test("a sale of goods another shoppe sent counts for that shoppe, and the switch puts it back", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes); await page.evaluate(seedMoves);
  await page.reload();
  const moved = card(page, "Moved between your shoppes"), box = page.locator('[data-k="ledger:moves"]');

  // The one that sold it: the PoE came in here, the profit is the other's
  await ledger(page, "3");
  await expect(moved).toContainText("160 Red dyefrom Kelp and Colour, on Merry Haddock");
  await expect(moved).toContainText("50 Red dyesold by this shoppe for Kelp and Colour");
  await expect(page.locator(".hk.ledger")).toContainText("came in, 5,500 of it for goods of your other shoppes");
  await expect(profit(page)).toHaveText("−2,100");
  await page.locator('[data-k="tab:overview"]').click();
  await expect(card(page, "Last 7 days")).toContainText("5,500 came in for goods your other shoppes sent");

  // The one that sent it, by the name of the shoppe that sold it and not the buyer's villa
  await ledger(page, "2");
  await expect(card(page, "What earned the most")).toContainText("Sold at The Loose Thread");
  await expect(card(page, "What earned the most")).not.toContainText("Villa");
  await expect(card(page, "Taken out for yourselves")).toContainText("40 Red dye");
  const with_ = await profit(page).textContent();

  // All together it's the same with and without
  await page.locator(".bz-nav [data-page=ledger]").click();
  const all = await profit(page).textContent();
  await expect(moved).toContainText("from Kelp and Colour to The Loose Thread");
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(profit(page)).toHaveText(all!);
  await page.reload();
  await ledger(page, "2");
  await expect(box).not.toBeChecked();
  await expect(card(page, "What earned the most")).not.toContainText("Sold at");
  await expect(profit(page)).not.toHaveText(with_!);
  await ledger(page, "3");
  await expect(card(page, "What earned the most")).toContainText("Red dye");
  expect(errors).toEqual([]);
});

test("the card fits a small window", async ({ page }) => {
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 380, height: 760 });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes); await page.evaluate(seedMoves);
  await page.reload();
  await page.locator(".bz-nav [data-page=ledger]").click();
  await expect(card(page, "Moved between your shoppes")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
