// What other shoppes on the island sell and buy things for: on a shoppe's Overview, and on its Prices tab. All made up.
import { expect, test, type Page } from "@playwright/test";
import { MARKET } from "./business-seed";
import { calls, fakeNative } from "./fake-native";
import { seedShoppes } from "./shoppe-world";

const card = (page: Page, title: string) => page.locator(".hp", { has: page.locator("h2", { hasText: title }) });
async function start(page: Page, market: Record<string, string> = { emerald: MARKET }) {
  await fakeNative(page, { market, settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes);
  await page.reload();
}

test("the overview says who's cheaper and who pays more, and the list is read once for all of it", async ({ page }) => {
  await start(page);
  expect(await calls(page, "fetch_market_list")).toHaveLength(0); // not before you look at a shoppe
  await page.locator('[data-k="open:1"]').click();
  await expect(card(page, "Others sell cheaper").locator("tbody tr")).toHaveCount(2);
  await expect(card(page, "Others sell cheaper").locator("tbody tr").first()).toContainText(/Large cannon balls48.*41Barnacle Bill's Forge · has over 1,0007/);
  await expect(card(page, "Others pay more")).toContainText("Half a Horseshoe · wants over 1,000");
  await page.locator('[data-k="see:prices"]').first().click();
  await expect(page.locator(".bz-tabs .on")).toHaveText("Prices");
  await page.getByLabel("Switch shoppe").selectOption({ label: "Kelp and Colour" });
  await page.locator('[data-k="tab:overview"]').click();
  await expect(card(page, "Prices on your island")).toContainText("Nobody on Alpha sells cheaper than you");
  // Opened again within the hour, it's still there
  await page.reload();
  await page.locator('[data-k="open:1"]').click();
  await expect(card(page, "Others sell cheaper")).toBeVisible();
  expect(await calls(page, "fetch_market_list")).toHaveLength(0); // the calls start over with the page
});

test("the prices tab: the same price, showing all, and ignoring what you'd rather keep", async ({ page }) => {
  await start(page);
  await page.locator('[data-k="open:1"]').click();
  await page.locator('[data-k="tab:prices"]').click();
  const sell = card(page, "What you sell"), buy = card(page, "What you buy");
  await expect(sell.locator("tbody tr")).toHaveCount(3);
  await expect(sell).toContainText("Same price");
  await expect(buy.locator("tbody tr")).toHaveCount(1);
  await buy.getByRole("button", { name: "Show all 2" }).click();
  await expect(buy).toContainText("You pay the most");
  await page.getByLabel("Don't compare Large cannon balls").check();
  await expect(sell.locator("tbody tr")).toHaveCount(2);
  await expect(page.locator(".talk").last()).toContainText("1 of the 2 things you sell is cheaper somewhere else on Admiral.");
  await page.locator('[data-k="tab:overview"]').click();
  await expect(card(page, "Others sell cheaper")).not.toContainText("Large");
  await page.locator('[data-k="tab:prices"]').click();
  await page.getByRole("button", { name: "Show 1 ignored" }).click();
  await page.getByLabel("Don't compare Large cannon balls").uncheck();
  await expect(sell.locator("tbody tr")).toHaveCount(3);
  // By hand it isn't read again right away either
  await page.locator('[data-k="market"]').click();
  await expect(page.locator("#undo")).toContainText("less than five minutes ago");
  expect(await calls(page, "fetch_market_list")).toHaveLength(1);
});

test("without the list it says so and tries once", async ({ page }) => {
  await start(page, {});
  await page.locator('[data-k="open:1"]').click();
  await expect(card(page, "Prices on your island")).toContainText("Couldn't read the game's public market list");
  await page.locator('[data-k="tab:prices"]').click();
  await expect(page.locator(".empty")).toContainText("tries again in an hour");
  expect(await calls(page, "fetch_market_list")).toHaveLength(1);
});
