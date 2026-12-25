// Barnacle for Business, for 2.0.0-beta.4.5: copies that come in by themselves, an empty orders page, what's new, kinds of
// products, the Highlights tab, and watching from the main window. Every shoppe is made up.
import { expect, test, type Page } from "@playwright/test";
import { INVENTORY, PRICES, drawGame, type Drawn } from "./business-seed";
import { fakeNative } from "./fake-native";
import { seedGoals, seedShoppes } from "./shoppe-world";

const PANEL: Drawn = { shoppe: "Test Forge", trade: "Iron Monger", owner: "Testmate", managers: ["Pengybr"], tax: ["Weekly tax:", "7,250", "Due in 5 days."] };
const row = (item: string, qty: string) => ({ buyer: "Testbuyer", item, qty, last: "Worked on today", ready: "8 hours", escrow: "100" });
const copy = (page: Page, mark: number, text: string | null) => page.evaluate(([mark, text]) => { (window as any).__copy = { mark, text }; }, [mark, text] as const);
const slow = { timeout: 40_000 };

test("what's copied in the game comes in by itself, and the small window says what's new", async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await page.click("#watch");
  await page.setViewportSize({ width: 340, height: 860 });
  const side = page.locator("#beside"), step = (name: string) => side.locator(".beside-steps > li", { has: page.locator(`b:text-matches("^${name}")`) });
  await drawGame(page, PANEL);
  await side.getByRole("button", { name: "Add it" }).click(slow);
  await expect(side).toContainText("What you copy in the game comes in by itself");

  // Nobody pastes anything
  await copy(page, 5, PRICES);
  await expect(step("Prices")).toContainText("3 things", slow);
  await expect(step("Prices").locator(".news")).toContainText("Read just now");
  await expect(step("Prices").getByRole("button", { name: "Paste" })).toBeVisible(); // it stays
  await copy(page, 6, INVENTORY);
  await expect(step("Inventory")).toContainText("120,500 PoE in the coffers", slow);
  await copy(page, 7, INVENTORY.replace("120500", "121500"));
  await expect(step("Inventory").locator(".news")).toContainText("Updated just now: 1,000 PoE more in the coffers", slow);
  // Something else that was copied is left alone
  await copy(page, 8, "hello mates");
  await page.waitForTimeout(3000);
  await expect(page.locator("#undo")).not.toContainText("What you copied starts with");

  // An empty orders page counts as read
  await drawGame(page, { ...PANEL, rows: [], total: "0" });
  await expect(step("Orders")).toHaveClass(/done/, slow);
  await expect(step("Orders")).toContainText("No orders right now");
  await drawGame(page, { ...PANEL, rows: [row("Large cannon balls", "20"), row("Small cannon balls", "30")], total: "200" });
  await expect(step("Orders").locator(".news")).toContainText("Updated just now: 2 new orders", slow);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/news.png` });

  // "For This Shoppe" is another table: with rows or without, it's never taken for the orders, also when it's opened again
  for (const rows of [[row("Large cannon balls", "500")], []]) for (let i = 0; i < 2; i++) {
    await drawGame(page, { ...PANEL, rows, forShoppe: true });
    await page.waitForTimeout(3500);
    await drawGame(page, PANEL);
    await page.waitForTimeout(2500);
    await expect(step("Orders")).toContainText("2 read, and they add up");
    await expect(step("Orders").locator(".news")).toContainText("Updated"); // not "nothing new"
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(errors).toEqual([]);
});

test("Costs lists products by kind, and shows only the kinds you pick", async ({ page }) => {
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes);
  await page.reload();
  await page.locator(".shop", { hasText: "Kelp and Colour" }).getByRole("button", { name: "Open" }).click();
  await page.click('[data-k="tab:costs"]');
  const kinds = page.getByRole("group", { name: "What to show" }), chip = (name: RegExp) => kinds.getByRole("button", { name });
  await expect(kinds.locator("button")).toHaveText([/^Everything/, /^Potions/, /^Limited edition paints/, /^Paints/, /^Enamels/, /^Dyes/, /^Rum spice/, /^Lacquer and varnish/]);
  await expect(chip(/^Everything/)).toHaveAttribute("aria-pressed", "true");
  await chip(/^Dyes/).click();
  const shown = page.locator("#page .thing b", { hasText: / (paint|dye|enamel)$/ }), counted = page.locator("#page .bz-row .quiet", { hasText: "products" });
  await expect(counted).toHaveText(/^5 of \d+ products$/);
  await chip(/^Rum spice/).click();
  await expect(counted).toHaveText(/^6 of \d+ products$/);
  await expect(chip(/^Dyes/)).toHaveAttribute("aria-pressed", "true");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kinds.png` });
  await chip(/^Everything/).click();
  await expect(counted).toHaveText(/^\d+ products$/);
  expect(await shown.count()).toBeGreaterThan(0);
});

test("the main window: Highlights in the place of Crew, and Watch the game", async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 760 });
  await fakeNative(page, { settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  const tab = (n: string) => page.locator(`.tabs [data-tab="${n}"]`), high = page.locator("#highlights");
  await expect(tab("highlights")).toBeHidden();
  await page.click("#mode-shoppes");
  await expect(tab("crew")).toBeHidden();
  await tab("highlights").click();
  await expect(high).toContainText("Add your shoppes first");
  await page.evaluate(seedShoppes);
  await page.evaluate(seedGoals);
  await page.reload();
  await tab("highlights").click();
  await expect(high.locator(".high-goals li").first()).toBeVisible();
  await expect(high.locator(".high-list li").first()).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/highlights.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await high.getByRole("button", { name: /Goals|goals/ }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_business_go")!))).toMatchObject({ page: "goals", watch: false });
  await tab("shoppes").click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/shoppes-tab.png`, fullPage: true });
  await page.click("#shoppes-watch");
  expect(await page.evaluate(() => (window as any).__calls.filter(([c]: [string]) => c === "open_business_window").length)).toBe(2);
  // The business window starts watching right away, once
  await page.goto("/business.html");
  await expect(page.locator("#watch")).toHaveText("Stop watching");
  await page.reload();
  await expect(page.locator("#watch")).toHaveText("Watch the game");
  // Crew is back with a pillage
  await page.goto("/");
  await page.click("#mode-pillage");
  await expect(tab("crew")).toBeVisible();
  await expect(tab("highlights")).toBeHidden();
});
