// Help, the first time and Barney's coffee in the windows of 2.0. Every shoppe and run here is made up.
import { expect, test, type Page } from "@playwright/test";
import { SHOPPES } from "../edition.mjs";
import { calls, fakeNative } from "./fake-native";
import { seedRuns } from "./history-seed";
import { MARKET } from "./business-seed";
import { seedShoppes } from "./shoppe-world";

const WHO = "pengybr@emerald";
/** Headings on the page with no "?" beside them. */
const bare = (page: Page) => page.evaluate(() => [...document.querySelectorAll("h1, h2")].filter((h) => (h as HTMLElement).offsetParent && !h.querySelector(".qhelp") && !h.matches(".sign, .bz-head h1") && !h.closest(".preview, .det")).map((h) => h.textContent));
async function business(page: Page, more: object = {}, seed = true) {
  await fakeNative(page, { settings: { ivt_business_window: WHO }, ...more });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  if (seed) { await page.evaluate(seedShoppes); await page.reload(); }
  await expect(page.locator("body[data-ready]")).toBeAttached();
}

test("every heading in Barnacle for Business has a ?", async ({ page }) => {
  test.skip(!SHOPPES, "it comes with 2.0");
  await business(page, { signedIn: true, market: { emerald: MARKET } });
  const nav = (p: string) => page.click(`.bz-nav [data-page=${p}]`);
  expect(await bare(page)).toEqual([]);
  await page.locator(".shop", { hasText: "Stubborn Anvil" }).getByRole("button", { name: "Open" }).click();
  for (const t of ["overview", "orders", "staff", "restock", "prices", "costs", "settings"]) { await page.click(t === "settings" ? `[data-k="settings"]` : `[data-k="tab:${t}"]`); await page.waitForTimeout(50); expect(await bare(page), t).toEqual([]); }
  await nav("recipes");
  expect(await bare(page)).toEqual([]);
  await page.locator("button.chip", { hasText: "Large cannon balls" }).first().click();
  await page.waitForTimeout(50);
  expect(await bare(page)).toEqual([]);
  await nav("staff");
  expect(await bare(page)).toEqual([]);
  await nav("phone");
  await page.getByRole("button", { name: "Switch it on" }).click();
  await page.getByRole("button", { name: "Link a phone" }).click();
  await expect(page.locator(".ph-code")).toBeVisible();
  expect(await bare(page)).toEqual([]);
});

test("every heading in the history and My page has a ?", async ({ page }) => {
  await fakeNative(page, { signedIn: true });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/history.html");
  await page.evaluate(seedRuns, { count: 20, who: WHO });
  await page.evaluate((w) => { localStorage.setItem("ivt_history_window", w); localStorage.setItem("ivt_page_window", w); }, WHO);
  await page.goto("/history.html");
  for (const k of ["atlantis", "kraken", "pillage"]) { await page.click(`[data-kind=${k}]`); await page.waitForTimeout(150); expect(await bare(page), k).toEqual([]); }
  await page.goto("/mypage.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  expect(await bare(page)).toEqual([]);
});

test("the first time, a list ticks itself off; it can be hidden and brought back", async ({ page }) => {
  test.skip(!SHOPPES, "it comes with 2.0");
  await business(page, { showNew: true }, false);
  const list = page.locator(".hp", { hasText: "Getting started" }).last();
  await expect(list).toContainText("0 of 2 done");
  await page.evaluate(seedShoppes);
  await page.reload();
  await expect(page.locator(".shop")).toHaveCount(3);
  await expect(list).toHaveCount(0); // it's all there already
  await page.click("text=Getting started");
  await expect(list).toContainText("2 of 2 done");
  await list.getByRole("button", { name: "Look" }).click();
  await expect(page.locator(".bz-nav .on")).toHaveText("Phone");
  await page.click(".bz-nav [data-page=shoppes]");
  await list.getByRole("button", { name: "Hide this" }).click();
  await expect(list).toHaveCount(0);
  await page.goto("/history.html");
  await expect(page.locator(".new-here")).toContainText("Every run is saved by itself");
  await page.click("text=Got it");
  await page.reload();
  await expect(page.locator(".new-here")).toHaveCount(0);
});

test("the main window opens the help and the coffee page for the others, and a note answered in one is gone from all", async ({ page, context }) => {
  test.skip(!SHOPPES, "Barnacle for Business comes with 2.0");
  const due = JSON.stringify({ firstRun: 1, nextAt: 1, shown: 0, off: false });
  await fakeNative(page, { settings: { ivt_business_window: WHO, ivt_coffee: due, ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await expect(page.locator("#coffee-card")).toBeVisible();
  const shop = await context.newPage();
  await shop.goto("/business.html");
  await expect(shop.locator("#foot .coffee-card")).toContainText("minding your counter");
  await shop.locator("#watch + .qhelp").click();
  await expect.poll(async () => JSON.stringify(await calls(page, "plugin:opener|open_url"))).toContain("/shoppe-orders#watching-the-game");
  await shop.locator("#foot").getByRole("button", { name: "Buy Barney a coffee" }).click();
  await expect.poll(async () => JSON.stringify(await calls(page, "plugin:opener|open_url"))).toContain("buymeacoffee.com/barnacledev");
  await expect(shop.locator("#foot .coffee-card")).toHaveCount(0);
  await expect(page.locator("#coffee-card")).toBeHidden();
  // Switched off in Settings: not even the small line at the bottom
  await expect(shop.locator(".wfoot")).toContainText("Buy Barney a coffee");
  await page.evaluate(() => localStorage.setItem("ivt_coffee", JSON.stringify({ ...JSON.parse(localStorage.getItem("ivt_coffee")!), off: true })));
  await expect(shop.locator(".wfoot")).not.toContainText("coffee");
});

test("people who update see what's new once; somebody new gets the setup guide instead", async ({ page }) => {
  await fakeNative(page, { showNew: true, settings: { ivt_checklist_hidden: "1" } });
  await page.setViewportSize({ width: 280, height: 700 });
  await page.goto("/");
  await expect(page.locator("#new20")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.click("#new20-close");
  await page.reload();
  await expect(page.locator("#new20")).toBeHidden();
});
test("a new player isn't told what's new", async ({ page }) => {
  await fakeNative(page, { showNew: true, showGuide: true });
  await page.goto("/");
  await expect(page.locator("#guide")).toBeVisible();
  await page.click("#guide-skip");
  await expect(page.locator("#new20")).toBeHidden();
});
