// Prices under what they cost, abandoned orders, and working out a bid ticket. All made up.
import { expect, test, type Page } from "@playwright/test";
import { MARKET } from "./business-seed";
import { fakeNative } from "./fake-native";
import { seedShoppes } from "./shoppe-world";

const card = (page: Page, title: string) => page.locator(".hp", { has: page.locator("h2", { hasText: title }) });
async function start(page: Page) {
  await fakeNative(page, { market: { emerald: MARKET }, settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes);
  // The forge now sells small balls under cost, asks too little for iron, and has an order nobody picked up
  await page.evaluate(() => new Promise<void>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => { const t = r.result.transaction("shoppes", "readwrite"), st = t.objectStore("shoppes"), g = st.get("1"); g.onsuccess = () => {
    const s = g.result, at = (n: string) => s.stock.find((l: { item: string }) => l.item === n);
    at("Small cannon balls").sell = 2; at("Iron").use = 9; s.charged = { basic: 8, skilled: 25, expert: 40 };
    s.orders.push({ buyer: "Tidewell", item: "Small cannon balls", qty: 20, last: "Worked on", ready: "Abandoned", escrow: null });
    st.put(s); }; t.oncomplete = () => { r.result.close(); ok(); }; }; }));
  await page.reload();
}

test.use({ deviceScaleFactor: process.env.LOSS_SHOTS ? 2 : 1 });
test("prices under what they cost: needs you, the list on Costs, and Ignore", async ({ page }) => {
  await start(page);
  await expect(page.locator(".shop", { hasText: "Stubborn Anvil" })).toContainText("3 prices are less than they cost you");
  await page.locator('[data-k="open:1"]').click();
  const needs = card(page, "Needs you");
  await needs.locator(`[data-k="due-all"]`).click();
  await expect(needs).toContainText("1 abandoned order you can deliver");
  await needs.locator(".bz-line", { hasText: "3 prices" }).getByRole("button", { name: "Look" }).click();
  await expect(page.locator(".bz-tabs .on")).toHaveText("Costs");
  const loss = card(page, "Less than it costs you");
  await expect(loss.locator("tbody tr:not(.kind)")).toHaveCount(3);
  await expect(loss).toContainText("Use/cost, for each one");
  if (process.env.LOSS_SHOTS) await loss.screenshot({ path: `${process.env.LOSS_SHOTS}/losses.png` });
  await page.getByLabel("Ignore the loss on Small cannon balls").check();
  await expect(loss.locator("tbody tr:not(.kind)")).toHaveCount(2);
  await loss.getByRole("button", { name: "Show 1 ignored" }).click();
  await page.getByLabel("Ignore the loss on Small cannon balls").uncheck();
  await expect(loss.locator("tbody tr:not(.kind)")).toHaveCount(3);
  await page.locator('[data-k="tab:orders"]').click();
  await expect(card(page, "Abandoned")).toContainText("Nobody picked these up for 40 days");
});

test("the main window counts them too", async ({ page }) => {
  await start(page);
  await page.goto("/");
  await expect(page.locator("#shoppes-due")).toContainText("3 prices are less than they cost you");
  await expect(page.locator("#shoppes-due")).toContainText("1 abandoned order you can deliver");
});

test("working out a bid ticket, next to the dock", async ({ page }) => {
  await start(page);
  await page.locator('[data-k="open:1"]').click();
  await page.locator('[data-k="tab:costs"]').click();
  await page.locator('[data-k="bid"]').click();
  const bid = card(page, "What a bid ticket costs");
  await bid.getByLabel("What", { exact: true }).fill("woo");
  await bid.getByRole("option", { name: "Wood", exact: true }).click();
  await bid.getByLabel("Your bid for one").fill("4");
  await bid.getByLabel("How many").fill("1000");
  await expect(bid).toContainText("4,210");
  await expect(bid).toContainText("Each one costs you4.2");
  await expect(bid).toContainText("the ticket is 0.8 cheaper"); // what the shoppe offers, 5
  await expect(bid).toContainText("Knotty Business"); // and the cheapest on the island, 9
  await expect(bid).toContainText("the ticket is 4.8 cheaper");
  if (process.env.LOSS_SHOTS) await bid.screenshot({ path: `${process.env.LOSS_SHOTS}/bid.png` });
  await bid.getByLabel("How many").fill("2");
  await expect(bid).toContainText("dearer");
  await bid.locator('[data-k="bid:close"]').click();
  await expect(bid).toHaveCount(0);
});
