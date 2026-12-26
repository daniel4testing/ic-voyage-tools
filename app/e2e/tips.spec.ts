// Barney's pop-ups over the game, for 2.0.0-beta.4.5. The window over the game is the app's own (game_tip in lib.rs); here
// its page is opened beside it, to see what it says. Every shoppe is made up.
import { expect, test, type Page } from "@playwright/test";
import { INVENTORY, PRICES, drawGame, type Drawn } from "./business-seed";
import { calls, fakeNative } from "./fake-native";

const BUTTONS = ["Help wanted", "Edit news", "Throw party", "Arrange furniture", "Building Records"];
const PANEL: Drawn = { shoppe: "Test Forge", trade: "Iron Monger", owner: "Testmate", managers: ["Pengybr"], tax: ["Weekly tax:", "7,250"], buttons: BUTTONS };
const SCENE: Drawn = { ...PANEL, scene: true }, STOCK: Drawn = { ...PANEL, tabs: ["Inventory", "Buy/Sell Commodities", "Market Bidding"] }, MONEY: Drawn = { ...PANEL, tabs: ["Commodities", "Products", "Tax Rates"] };
const PRODUCTS = "key,Product,Enabled,Price adjustment\nlarge_cannon_balls,Large cannon balls,1,0";
const copy = (page: Page, mark: number, text: string) => page.evaluate(([mark, text]) => { (window as any).__copy = { mark, text }; }, [mark, text] as const);
const place = (page: Page) => page.evaluate(() => (window as any).__tip);
const slow = { timeout: 30_000 };

test("Barney points at what to copy, one thing at a time, and goes when it's done", async ({ page, context }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await drawGame(page, SCENE);
  await page.click("#watch");
  await page.setViewportSize({ width: 340, height: 860 });
  await page.waitForTimeout(3000);
  expect(await place(page)).toBeUndefined(); // it isn't on the list yet
  await page.locator("#beside").getByRole("button", { name: "Add it" }).click(slow);

  const tip = await context.newPage(), says = tip.locator(".tip-says"), ring = tip.locator("#ring");
  tip.on("pageerror", (e) => errors.push(String(e)));
  await tip.goto("/tip.html");
  await expect(says).toContainText("Click Manage the Shoppe", slow);
  await expect(ring).toBeHidden();
  await drawGame(page, STOCK);
  await expect(says).toContainText("Double-click “Inventory”", slow);
  await expect(ring).toBeVisible();
  expect(await place(page)).toMatchObject({ x: 6 });
  await copy(page, 5, INVENTORY);
  await expect(says).toContainText("Next, your prices", slow); // at once, on the same page
  await drawGame(page, MONEY);
  await expect(says).toContainText("“Commodities”", slow);
  await copy(page, 6, PRICES);
  await expect(says).toContainText("“Products”", slow);
  await copy(page, 7, PRODUCTS);
  await expect(says).toContainText("click Building Records", slow);
  await drawGame(page, SCENE);
  await expect(says).toContainText("Click here, and I'll show you how", slow);
  await expect(ring).toBeVisible();
  await drawGame(page, { ...PANEL, records: ["December 25, 2026, 2:15 PM", "December 25, 2026, 11:26 AM", "December 24, 2026, 7:11 AM"] });
  await expect(says).toContainText("Click Download older entries", slow);
  await expect(ring).toBeHidden();

  // Switched off and on again
  const box = page.getByLabel("Barney shows me what to copy");
  await box.uncheck();
  await expect.poll(() => place(page)).toBeNull();
  const asked = (await calls(page, "game_tip")).length;
  await page.waitForTimeout(4500);
  expect((await calls(page, "game_tip")).length).toBe(asked);
  await box.check();
  await expect.poll(() => place(page), slow).not.toBeNull();
  // Not in a puzzle, and not after you stop
  await page.evaluate(() => localStorage.setItem("ivt_in_puzzle", "1"));
  await expect.poll(() => place(page), slow).toBeNull();
  await page.evaluate(() => localStorage.removeItem("ivt_in_puzzle"));
  await expect.poll(() => place(page), slow).not.toBeNull();
  await page.locator("#beside").getByRole("button", { name: "Stop watching" }).click();
  await expect.poll(() => place(page)).toBeNull();
  expect(errors).toEqual([]);
});

test("he thanks you after the last one, and doesn't come back the same day", async ({ page, context }) => {
  test.setTimeout(100_000);
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await drawGame(page, SCENE);
  await page.click("#watch");
  await page.locator("#beside").getByRole("button", { name: "Add it" }).click(slow);
  await expect.poll(() => place(page), slow).toBeTruthy();
  const tip = await context.newPage();
  await tip.goto("/tip.html");
  await copy(page, 5, PRICES);
  await expect(tip.locator(".tip-says")).toContainText("Click Manage the Shoppe");
  await expect(page.locator("#beside")).toContainText("3 things", slow);
  await copy(page, 6, PRODUCTS);
  await page.waitForTimeout(4500);
  await copy(page, 7, "December 20, 2026, 12:05 PM\t48\tSold 1 unit of Large cannon balls to Testbuyer at Test Forge.");
  await page.waitForTimeout(4500);
  await copy(page, 8, INVENTORY);
  await expect(tip.locator(".tip-says")).toContainText("Thank you, Cap!", slow);
  await expect.poll(() => place(page), slow).toBeNull();
});

test("he shows up quickly, and the records come in even while all of them are selected", async ({ page, context }) => {
  test.setTimeout(100_000);
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await drawGame(page, SCENE);
  await page.click("#watch");
  await page.locator("#beside").getByRole("button", { name: "Add it" }).click(slow);
  await expect.poll(() => place(page), slow).toBeTruthy();
  const tip = await context.newPage(), says = tip.locator(".tip-says");
  await tip.goto("/tip.html");
  // A page seen before is known by its looks: he's there in a moment
  for (const [d, words] of [[STOCK, "“Inventory”"], [SCENE, "Manage the Shoppe"], [MONEY, "“Commodities”"], [SCENE, "Manage the Shoppe"]] as const) { await drawGame(page, d); await expect(says).toContainText(words, slow); }
  for (const [d, words] of [[STOCK, "“Inventory”"], [MONEY, "“Commodities”"]] as const) {
    await drawGame(page, d);
    await expect(says).toContainText(words, { timeout: 1500 });
  }
  await copy(page, 5, PRICES);
  await expect(says).toContainText("“Products”", { timeout: 1500 });
  // On the records, with nothing in the picture to say which shoppe it is
  const records = ["December 20, 2026, 12:05 PM", "December 20, 2026, 11:26 AM", "December 19, 2026, 7:11 AM"];
  await drawGame(page, { ...PANEL, records });
  await expect(says).toContainText("Ctrl+A, then Ctrl+C", { timeout: 1500 });
  await page.evaluate(() => { const b = new Uint8Array((window as any).__picture), v = new DataView(b.buffer), w = v.getUint32(0, true); for (let y = 354; y < 425; y++) b.fill(200, 8 + (y * w + 1160) * 4, 8 + (y * w + 1430) * 4); });
  await page.waitForTimeout(4000);
  await copy(page, 6, "December 20, 2026, 12:05 PM\t48\tSold 1 unit of Large cannon balls to Testbuyer at Test Forge.");
  await expect(page.locator("#beside .beside-steps > li", { hasText: "Building Records" }).locator(".news")).toContainText("just now", slow);
  // Copied: he says so. Opened again another day, he helps again even though they aren't due
  await drawGame(page, { ...PANEL, records });
  await expect(says).toContainText("Got them!", slow);
});
