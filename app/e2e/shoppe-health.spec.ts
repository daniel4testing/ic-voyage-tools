// The Barnacle Health score (2.0): on a shoppe's Overview and on All shoppes, with what helps it. All made up.
import { expect, test, type Page } from "@playwright/test";
import { MARKET } from "./business-seed";
import { fakeNative } from "./fake-native";
import { seedShoppes } from "./shoppe-world";

const DAY = 86_400_000, health = (page: Page) => page.locator(".health");
async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { market: { emerald: MARKET }, settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes);
  await page.reload();
  return errors;
}
/** Changes a shoppe as it's saved. `until`: its records stop there. `sold`: this part of what it sold. */
async function change(page: Page, more: object, { until = 0, sold = 1, id = "1" } = {}) {
  await page.evaluate(async ({ more, until, sold, id }) => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); }), t = db.transaction(["shoppes", "ledger"], "readwrite");
    const get = <T,>(n: string) => new Promise<T>((ok) => { const r = t.objectStore(n).get(id); r.onsuccess = () => ok(r.result); });
    const s = await get<object>("shoppes"), l = await get<{ lines: { at: number; poe: number; text: string }[]; spans: number[][] }>("ledger");
    t.objectStore("shoppes").put({ ...s, ...more });
    if (until) { l.lines = l.lines.filter((x) => x.at < until); l.spans = [[l.lines[0].at, until]]; }
    if (sold < 1) for (const x of l.lines) { const n = Number(/^Sold (\d+)/.exec(x.text)?.[1] ?? 0); if (n) { const less = Math.ceil(n * sold); x.poe = Math.round((x.poe / n) * less); x.text = x.text.replace(/\d+/, String(less)); } }
    if (l) t.objectStore("ledger").put(l);
    await new Promise((ok) => { t.oncomplete = ok; });
    db.close();
  }, { more, until, sold, id });
  await page.reload();
}
const open = (page: Page) => page.locator('[data-k="open:1"]').click();
const score = async (page: Page) => Number(await health(page).locator(".hl-dial text").first().textContent());

test("the score says why and where to go, and All shoppes shows the same number", async ({ page }) => {
  const errors = await start(page);
  await open(page);
  await expect(health(page).locator(".hl-part")).toHaveCount(5);
  await expect(health(page)).toContainText("Only you see this");
  await expect(health(page).locator(".hl-do .bz-line").first()).toContainText(/Restock 2 things, one a best seller\+\d+Look/);
  const n = await score(page);
  expect(n).toBeGreaterThan(59);
  await page.locator('[data-k="health:stock"]').click();
  await expect(page.locator(".bz-tabs .on")).toHaveText("Restock");
  await page.getByText("‹ All shoppes").click();
  await expect(page.locator(".shop", { hasText: "Stubborn Anvil" }).locator(".hl-badge")).toHaveText(String(n));
  expect(errors).toEqual([]);
});

test("coffers that can't pay the rent put it in the red", async ({ page }) => {
  await start(page);
  await change(page, { coffers: 3800, coffersAt: Date.now() - 1000 });
  await expect(page.locator(".shop", { hasText: "Stubborn Anvil" }).locator(".hl-badge")).toHaveClass(/h-trouble/);
  await open(page);
  await expect(health(page)).toContainText("In trouble");
  await expect(health(page).locator(".hl-do .bz-line")).toHaveCount(1);
  await expect(health(page)).toContainText("Put 1,200 in the coffers for the rent");
});

test("old records aren't counted, and a shoppe that supplies the others isn't losing PoE", async ({ page }) => {
  await start(page);
  await change(page, {}, { until: Date.now() - 20 * DAY });
  await open(page);
  await expect(health(page).locator(".hl-part").first()).toContainText("not counted");
  await expect(health(page).locator(".hl-do")).toContainText("Copy the Building Records");
  expect(await score(page)).toBeLessThan(80);
  await start(page);
  await change(page, { coffers: 21_000, coffersAt: Date.now() - 1000 }, { sold: 0.1 });
  await expect(page.locator(".shop", { hasText: "Stubborn Anvil" })).toContainText("Costs more than it earns");
  await expect(page.locator(".shop", { hasText: "Stubborn Anvil" })).not.toContainText("All good");
  await open(page);
  await expect(health(page)).toContainText("Needs care");
  await expect(health(page)).toContainText(/Earn [\d,]+ more a week/);
  await page.locator('[data-k="supplies-link"]').click();
  await expect(health(page).locator(".hl-part").first()).toContainText("It supplies your others");
  expect(await score(page)).toBeGreaterThan(59);
  await page.locator('[data-k="settings"]').click();
  await expect(page.locator('[data-k="supplies"]')).toBeChecked();
  await page.locator('[data-k="supplies"]').uncheck();
  await page.locator('[data-k="settings-back"]').click();
  await expect(health(page)).toContainText("Needs care");
});

test("a shoppe with nothing in it yet has no score, only what to set up", async ({ page }) => {
  await start(page);
  await change(page, { stock: [], stockAt: null, coffers: null, coffersAt: null, orders: [], ordersAt: null }, { id: "3" });
  await expect(page.locator(".shop", { hasText: "Loose Thread" }).locator(".hl-badge")).toHaveCount(0);
  await page.locator('[data-k="open:3"]').click();
  await expect(page.locator(".hp", { hasText: "Set up this shoppe" }).first()).toBeVisible();
  await expect(health(page)).toHaveCount(0);
});

test("without minimums in the game, the stock is about best sellers that ran out", async ({ page }) => {
  await start(page);
  const none = (have: number) => page.evaluate(async (have) => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); }), t = db.transaction("shoppes", "readwrite"), r = t.objectStore("shoppes").get("1");
    r.onsuccess = () => t.objectStore("shoppes").put({ ...r.result, needs: [], stock: r.result.stock.map((l: { sell: number | null }) => ({ ...l, min: 0, ...(l.sell === null ? {} : { have }) })) });
    await new Promise((ok) => { t.oncomplete = ok; });
    db.close();
  }, have);
  await none(500);
  await page.reload();
  await open(page);
  await expect(health(page).locator(".hl-part").nth(2)).toContainText("15 of 15");
  const full = await score(page);
  await none(0);
  await page.reload();
  await open(page);
  await expect(health(page).locator(".hl-part").nth(2)).toContainText("0 of 15");
  await expect(health(page).locator(".hl-do")).toContainText(/Restock (1 best seller|\d best sellers) you've run out of/);
  expect(await score(page)).toBeLessThan(full);
});
