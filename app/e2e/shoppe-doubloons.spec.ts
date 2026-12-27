// Doubloons in costs and recipes, and things that aren't kept in stock on purpose (2.0).
import { expect, test, type Page } from "@playwright/test";
import { fakeNative } from "./fake-native";
import { seedShoppes } from "./shoppe-world";

const card = (page: Page, title: string) => page.locator(".hp", { has: page.locator("h2", { hasText: title }) });
const tab = (page: Page, name: string) => page.locator(".bz-tabs").getByRole("button", { name }).click();
const shot = async (page: Page, name: string, on = page.locator("body")) => { if (process.env.SHOTS) await on.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
/** Three made-up shoppes, the first one with everything for a cutlass. */
async function start(page: Page, ocean = "emerald") {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { settings: { ivt_business_window: `pengybr@${ocean}`, ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes);
  await page.evaluate(async (ocean) => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); }), t = db.transaction("shoppes", "readwrite").objectStore("shoppes");
    const all = await new Promise<{ id: string; stock: object[] }[]>((ok) => { const r = t.getAll(); r.onsuccess = () => ok(r.result); });
    const line = (item: string, buy: number, sell: number | null = null) => ({ item, have: 100, min: 0, max: 0, buy, sell, use: buy });
    for (const s of all) await new Promise((ok) => { t.put({ ...s, ocean, charged: { basic: 20, skilled: 30, expert: 40 }, ...(s.id === "1" ? { own: Object.fromEntries(["Red enamel", "Black enamel", "Iron"].map((i) => [i, { way: "dock", qty: null, price: { "Red enamel": 40, "Black enamel": 90, "Iron": 11 }[i] }])) } : {}),
      stock: [...s.stock, ...(s.id === "1" ? [line("Masuyite", 30), line("Red enamel", 40), line("Black enamel", 90)] : s.id === "2" ? [line("Kraken's blood", 900), line("Old man's beard", 10), line("Black paint", 300, 420), line("Red paint", 60, 95)] : [])] }).onsuccess = ok; });
    db.close();
  }, ocean);
  await page.reload();
  return errors;
}
const row = (page: Page, item: string) => page.locator("#page tr:not(:has(td.ignore))", { has: page.locator("td:first-child", { hasText: item }) }).first();

test("doubloons count once they're switched on: in the cost on the dock, apart for what's ordered", async ({ page }) => {
  const errors = await start(page);
  await page.locator('[data-k="open:2"]').click();
  await tab(page, "Costs");
  const money = async (item: string, nth: number) => Number((await row(page, item).locator("td").nth(nth).locator("b").textContent())!.replace(/,/g, ""));
  await expect(page.locator("#page th", { hasText: "Doubloons" })).toHaveCount(0);
  await card(page, "What you pay for materials").getByLabel("Your own price for Hemp oil").waitFor();
  const before = await money("Red paint", 3);
  await page.getByLabel("Count doubloons").check();
  await expect(card(page, "Doubloons")).toContainText("Type what you pay for a doubloon");
  await expect(row(page, "Black paint").locator("td").nth(3)).toHaveText("2for 12");
  await page.getByLabel("What one doubloon costs you, in PoE").fill("1,200");
  await page.keyboard.press("Enter");
  await expect(row(page, "Black paint").locator("td").nth(3)).toContainText("2,400 PoE");
  expect(await money("Red paint", 4)).toBeCloseTo(before + 100, 0);
  await page.mouse.move(0, 0);
  await shot(page, "costs-dock");
  // Kept, and the same on another shoppe of the ocean. What's ordered has them apart
  await page.reload();
  await page.locator('[data-k="open:1"]').click();
  await tab(page, "Costs");
  const cutlass = row(page, "Cutlass");
  await expect(cutlass.locator("td").nth(3)).toContainText("3");
  await expect(cutlass.locator("td").nth(3)).toContainText("3,600 PoE");
  await expect(cutlass.locator("small", { hasText: "with doubloons" })).toHaveCount(2);
  await cutlass.scrollIntoViewIfNeeded();
  await shot(page, "costs-made");
  // The recipe: the colors change how many, and your own number beats the list's
  await cutlass.getByRole("button", { name: "Open recipe" }).click();
  const order = card(page, "What an order costs others");
  await expect(order).toContainText("3 doubloons to deliver");
  await page.getByLabel("First color").selectOption("black");
  await expect(order).toContainText("4 doubloons to deliver");
  await expect(page.locator(".tn.root > .tn-box")).toContainText("4 doubloons (4,800)");
  await page.getByLabel("Second color").selectOption("red");
  await expect(page.locator(".hk")).toContainText("PoE in all, before tax, with doubloons");
  await shot(page, "recipe", page.locator("#page"));
  const own = page.getByLabel(/^Doubloons for one order of Cutlass/);
  await own.fill("7"); await page.keyboard.press("Enter");
  await expect(order).toContainText("7 doubloons to deliver");
  await own.fill(""); await page.keyboard.press("Enter");
  await expect(order).toContainText("4 doubloons to deliver");
  await page.getByLabel("Count doubloons").uncheck();
  await expect(order).not.toContainText("doubloon");
  expect(errors).toEqual([]);
});

test("Cerulean has no doubloons, so no switch either", async ({ page }) => {
  const errors = await start(page, "cerulean");
  await page.locator('[data-k="open:1"]').click();
  await tab(page, "Costs");
  await expect(card(page, "What you pay for materials")).toBeVisible();
  await expect(page.getByLabel("Count doubloons")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("what's ignored never asks to be restocked, until it's unticked", async ({ page }) => {
  const errors = await start(page);
  await page.locator('[data-k="open:1"]').click();
  await expect(card(page, "Needs you")).toContainText("2 things to restock");
  await tab(page, "Restock");
  await shot(page, "restock-before");
  await card(page, "To get").getByLabel("Ignore Iron").check();
  await expect(card(page, "To get").locator("tr", { hasText: "Iron" })).toHaveCount(0);
  await expect(card(page, "In the hold").getByLabel("Ignore Iron")).toBeChecked();
  await card(page, "To get").getByRole("button", { name: "Show 1 ignored" }).click();
  await expect(card(page, "To get").getByLabel("Ignore Iron")).toBeChecked();
  await page.mouse.move(0, 0);
  await shot(page, "restock");
  await card(page, "In the hold").getByLabel("Ignore Large cannon balls").check();
  await expect(card(page, "To get")).toContainText("Nothing else is down to its minimum");
  // Anything can be ticked, also what has no minimum, and the box stands clear of the prices
  const hold = card(page, "In the hold");
  await expect(hold.getByRole("checkbox")).toHaveCount(await hold.locator("tr:has(td)").count());
  await hold.getByLabel("Ignore Masuyite").check();
  await expect(card(page, "To get")).toContainText("Hide what's ignored");
  await expect(card(page, "To get").getByLabel("Ignore Masuyite")).toBeChecked();
  const use = (await hold.locator("tr", { hasText: "Masuyite" }).locator("td").nth(6).boundingBox())!, box = (await hold.getByLabel("Ignore Masuyite").boundingBox())!;
  expect(box.x - use.x - use.width).toBeGreaterThanOrEqual(16);
  await shot(page, "restock-all");
  await hold.getByLabel("Ignore Masuyite").uncheck();
  await tab(page, "Overview");
  await expect(card(page, "Needs you")).not.toContainText("to restock");
  await expect(card(page, "To restock")).toContainText("Nothing to restock");
  // It's kept, and Undo or unticking brings it back
  await page.reload();
  await page.locator('[data-k="open:1"]').click();
  await tab(page, "Restock");
  await card(page, "In the hold").getByLabel("Ignore Iron").uncheck();
  await expect(card(page, "To get").locator("tr", { hasText: "Iron" })).toHaveCount(1);
  expect(errors).toEqual([]);
});
