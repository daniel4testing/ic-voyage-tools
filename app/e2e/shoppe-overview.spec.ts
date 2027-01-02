// A shoppe's Overview (2.0): what needs you, what it earns and the best of each tab, with a way to each. Its Settings are apart.
import { expect, test, type Page } from "@playwright/test";
import { fakeNative } from "./fake-native";
import { seedGoals, seedShoppes } from "./shoppe-world";

const card = (page: Page, title: string) => page.locator(".hp", { has: page.locator("h2", { hasText: title }) });
/** Changes the first shoppe as it's saved, and opens it. */
async function change(page: Page, more: object) {
  await page.evaluate(async (more) => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); }), t = db.transaction("shoppes", "readwrite").objectStore("shoppes");
    const s = await new Promise<object>((ok) => { const r = t.get("1"); r.onsuccess = () => ok(r.result); });
    await new Promise((ok) => { t.put({ ...s, ...more }).onsuccess = ok; });
    db.close();
  }, more);
  await page.reload();
  await page.locator('[data-k="open:1"]').click();
}
async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes); await page.evaluate(seedGoals);
  await page.reload();
  return errors;
}

test("the overview has the profit, best sellers, orders, stock and the closest goal, each with its tab", async ({ page }) => {
  const errors = await start(page);
  await page.locator('[data-k="open:1"]').click();
  await expect(card(page, "Last 7 days").locator(".ov-big")).toHaveText(/^\d,\d{3}$/);
  await expect(card(page, "Last 7 days")).toContainText(/more than the 7 days before/);
  await expect(page.locator(".ov-bars > div")).toHaveCount(6);
  await expect(card(page, "Best sellers")).toContainText("Large cannon balls");
  await expect(card(page, "To restock")).toContainText("get 1,660");
  await expect(card(page, "Closest goal")).toContainText("54%");
  await expect(page.locator(".ov")).not.toContainText("Owner");
  for (const [tab, title] of [["ledger", "Ledger"], ["orders", "Orders"], ["restock", "Restock"], ["goals", "Goals"]]) {
    await page.locator(`[data-k="see:${tab}"]`).first().click();
    await expect(page.locator(".bz-tabs .on")).toHaveText(title);
    await page.locator('[data-k="tab:overview"]').click();
  }
  await page.locator('[data-k="settings"]').click();
  await expect(card(page, "About")).toContainText("Pengybr");
  await expect(card(page, "On your pirate page")).toBeVisible();
  // A shoppe without records says how to get them, not that it earned nothing
  await page.locator('[data-k="settings-back"]').click();
  await page.getByLabel("Switch shoppe").selectOption({ label: "The Loose Thread" });
  await expect(card(page, "Profit")).toContainText("Copy the Building Records");
  await expect(page.locator(".ov-big")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("records that stop days ago count up to there, and rent is only a warning when the coffers can't cover it", async ({ page }) => {
  await start(page);
  await page.locator('[data-k="open:1"]').click();
  await expect(card(page, "Needs you")).not.toContainText("Rent");
  await expect(card(page, "Last 7 days")).toContainText("5,000 rent comes out of them tomorrow. They cover it.");
  await change(page, { coffers: 3800, coffersAt: Date.now() - 1000 });
  await expect(card(page, "Needs you")).toContainText("Rent due tomorrow, coffers 1,200 short when read today");
  await page.locator('[data-k="rent-paid"]').click();
  await expect(card(page, "Needs you")).not.toContainText("Rent");
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); }), t = db.transaction("ledger", "readwrite").objectStore("ledger"), until = Date.now() - 15 * 86_400_000;
    const l = await new Promise<{ lines: { at: number }[] }>((ok) => { const r = t.get("1"); r.onsuccess = () => ok(r.result); }), lines = l.lines.filter((x) => x.at < until);
    await new Promise((ok) => { t.put({ ...l, lines, spans: [[lines[0].at, until]] }).onsuccess = ok; });
    db.close();
  });
  await change(page, {});
  await expect(card(page, "7 days up to")).toContainText("Your records stop there");
  await expect(page.locator(".ov-big")).not.toHaveText("0");
});
