// Finding somebody among many staff (2.0), on the big Staff page and in a shoppe. All made up.
import { expect, test, type Page } from "@playwright/test";
import { fakeNative } from "./fake-native";
import { seedShoppes } from "./shoppe-world";

const crew = ["Saltwick", "Barnswell", "Coralie", "Driftmoor", "Saltash"];
async function start(page: Page, more: string[]) {
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes);
  await page.evaluate(async (names) => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); }), t = db.transaction("staff", "readwrite");
    for (const [i, pirate] of names.entries()) t.objectStore("staff").put({ id: `m${i}`, ocean: "emerald", pirate, deluxe: false, badge: "yes", jobs: [{ shoppe: "1" }], levelsAt: Date.now(), crafts: { "Iron monger": { level: "basic", renewBy: null } }, changedAt: 1 });
    await new Promise((ok) => { t.oncomplete = ok; });
    db.close();
  }, more);
  await page.reload();
}
const box = (page: Page) => page.getByLabel("Find a pirate");
const names = (page: Page) => page.locator("tr", { has: page.getByRole("button", { name: "Edit", exact: true }) });

test("with many staff there's a box that finds them by name or note", async ({ page }) => {
  await start(page, crew);
  await page.locator(".bz-nav [data-page=staff]").click();
  await expect(names(page)).toHaveCount(9);
  await box(page).pressSequentially("salt");
  await expect(box(page)).toBeFocused();
  await expect(names(page)).toHaveCount(2);
  await expect(page.locator("#page")).toContainText("2 of 9 pirates");
  // The one being edited stays, whatever is typed
  await names(page).first().getByRole("button", { name: "Edit" }).click();
  await box(page).fill("second account");
  await expect(page.locator(".bz-form")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(names(page)).toHaveCount(1);
  await expect(names(page)).toContainText("Seaspray");
  // A shoppe's own Staff tab has its own box, and starts empty
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await page.locator('[data-k="open:1"]').click();
  await page.locator(".bz-tabs").getByRole("button", { name: "Staff" }).click();
  await expect(box(page)).toHaveValue("");
  await expect(names(page)).toHaveCount(9);
  await box(page).fill("nobody like this");
  await expect(names(page)).toHaveCount(0);
  await expect(page.locator("#page")).toContainText("0 of 9 pirates");
  await box(page).fill("");
  await expect(names(page)).toHaveCount(9);
  await page.setViewportSize({ width: 480, height: 860 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("with only a few staff there's no box", async ({ page }) => {
  await start(page, []);
  await page.locator(".bz-nav [data-page=staff]").click();
  await expect(names(page)).toHaveCount(4);
  await expect(box(page)).toHaveCount(0);
});
