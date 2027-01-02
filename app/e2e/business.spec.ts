// Barnacle for Business (2.0): its own window, and the Shoppes side of the main one. Every shoppe here is made up.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, calls, fakeNative, toMode } from "./fake-native";
import { INVENTORY, MY_SHOPPES, PRICES, TAXES, drawGame, type Drawn, type Row } from "./business-seed";

const button = (page: Page, name: string | RegExp, root = "#page") => page.locator(root).getByRole("button", { name, exact: typeof name === "string" });
async function business(page: Page, pages: Record<string, string> = {}) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { pages, settings: { ivt_business_window: "pengybr@emerald" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  return errors;
}
async function addShoppe(page: Page, name: string, type: string, more: Record<string, string> = {}) {
  await button(page, /^Add (a )?shoppe$/).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Type", { exact: true }).last().selectOption(type);
  for (const [label, value] of Object.entries(more)) await page.getByLabel(label).first().fill(value);
  await button(page, "Save").click();
  await expect(page.locator(".bz-title h1")).toContainText(name);
}
const paste = (page: Page, text: string) => page.evaluate((t) => { const d = new DataTransfer(); d.setData("text/plain", t); document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true })); }, text);
const day = (add: number) => { const d = new Date(); d.setDate(d.getDate() + add); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const WAGES = { "basic labor": "10", "skilled labor": "20", "expert labor": "30" };
const cell = (page: Page, row: string) => page.locator("tr, .shop", { hasText: row });

test("a shoppe is added, pasted prices give its costs, and it's all there after a restart", async ({ page }) => {
  const errors = await business(page);
  await expect(page.locator(".empty")).toContainText("in one place");
  await addShoppe(page, "Test Forge", "Iron monger", { ...WAGES, "Weekly rent": "5,000", "Rent due on": day(2), "PoE in the coffers": "3,800" });
  await expect(page.locator(".hp", { hasText: "Needs you" })).toContainText("Rent due in 2 days, coffers 1,200 short when read today");
  await paste(page, PRICES);
  await expect(page.locator("#undo")).toContainText("Prices and stock for 3 things");
  await button(page, "Costs").click();
  // 12 iron at 10, 4 wood at 5, 2 h basic and 5 h skilled make 10: (120 + 20 + 120) / 10. What an order is charged (Use/cost) doesn't matter
  await expect(cell(page, "Large cannon balls")).toContainText("26");
  await expect(cell(page, "Large cannon balls")).toContainText("+34");
  await button(page, "Restock").click();
  await expect(cell(page, "Under your minimum")).toContainText("600"); // up to the maximum of 1,000
  await paste(page, INVENTORY);
  await expect(cell(page, "Under your minimum")).toHaveCount(0);
  await expect(cell(page, "Kraken's blood")).toBeVisible();
  await page.reload();
  await button(page, "Open").click();
  await expect(page.locator(".ov")).toContainText("120,500");
  await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
  await paste(page, "some words");
  await expect(page.locator("#undo")).toContainText("isn't a prices, products or inventory table");
  expect(errors).toEqual([]);
});

test("a recipe opened from a shoppe's costs has that shoppe's wages and prices, not another one's of the same type", async ({ page }) => {
  await business(page);
  await addShoppe(page, "Test Forge", "Iron monger", WAGES);
  await paste(page, PRICES);
  await expect(page.locator("#undo")).toContainText("Prices and stock");
  await button(page, "‹ All shoppes").click();
  await addShoppe(page, "Second Anvil", "Iron monger", { "basic labor": "40", "skilled labor": "50", "expert labor": "60" });
  await paste(page, PRICES.replace("400,1,10", "400,1,14").replace("1,60,0", "1,90,0"));
  await expect(page.locator("#undo")).toContainText("Second Anvil: Prices and stock");
  const each = page.locator(".hk > *").nth(1), at = page.getByLabel("Made at");
  const open = async (name: string) => {
    await page.locator(".bz-nav [data-page=shoppes]").click();
    if (await button(page, "‹ All shoppes").count()) await button(page, "‹ All shoppes").click();
    await page.locator(".shop, .hp", { hasText: name }).getByRole("button", { name: "Open", exact: true }).click();
    await button(page, "Costs").click();
    const row = cell(page, "Large cannon balls"), cost = (await row.locator("td.num b").first().textContent())!;
    await row.getByRole("button", { name: "Open recipe" }).click();
    await expect(at.locator("option:checked")).toHaveText(name);
    await expect(page.locator(".tree")).toContainText(`at ${name}`);
    await expect(each).toContainText(cost);
    return cost;
  };
  const second = await open("Second Anvil"), first = await open("Test Forge");
  expect(second).not.toBe(first);
  // Made somewhere else by hand: that's kept, until it's opened from a shoppe again
  await at.selectOption({ label: "Second Anvil" });
  await expect(page.locator(".tree")).toContainText("at Second Anvil");
  await expect(each).toContainText(second);
  await page.reload();
  await page.locator(".bz-nav [data-page=recipes]").click();
  await expect(at.locator("option:checked")).toHaveText("Second Anvil");
  await page.locator(".tree").getByRole("button", { name: "Change" }).first().click();
  await page.locator("#ways").getByLabel("Where it's made").selectOption({ label: "Test Forge" });
  await page.locator("#ways").getByRole("button", { name: "Save" }).click();
  await expect(each).toContainText(first);
  await expect(at.locator("option:checked")).toHaveText("Test Forge");
  expect(await open("Second Anvil")).toBe(second);
  for (const width of [480, 1180]) { await page.setViewportSize({ width, height: 860 }); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `at ${width}`).toBeLessThanOrEqual(0); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/recipe-${width}.png` }); }
});

test("sales tax is in the costs, read again when it changed, from the game's website", async ({ page }) => {
  await fakeNative(page, { taxes: { emerald: TAXES }, settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await addShoppe(page, "Test Forge", "Iron monger", WAGES);
  await paste(page, PRICES);
  await expect(page.locator("#undo")).toContainText("Prices and stock");
  expect(await calls(page, "fetch_tax_page")).toHaveLength(0); // not before costs are looked at
  await button(page, "Costs").click();
  // Another 12 × 1.5 + 4 × 2 + 2 × 3 + 5 × 4 = 52 for 10
  await expect(cell(page, "Large cannon balls")).toContainText("31.2");
  await expect(cell(page, "Large cannon balls")).toContainText("+28.8");
  await expect(page.locator("#page")).toContainText("Sales tax is in the cost");
  await cell(page, "Large cannon balls").getByRole("button", { name: "Open recipe" }).click();
  await expect(page.locator(".tree")).toContainText("tax 520");
  expect(await calls(page, "fetch_tax_page")).toHaveLength(1);
  // An hour on, the game has other values: read again by itself
  await page.evaluate(() => { const t = JSON.parse(localStorage.getItem("ivt_business_tax")!); t.emerald.at -= 7_200_000; t.emerald.labor.basic = 1; localStorage.setItem("ivt_business_tax", JSON.stringify(t)); });
  await page.reload();
  await page.locator(".bz-nav [data-page=recipes]").click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_business_tax")!).emerald.labor.basic)).toBe(3);
  await expect(page.locator(".tree")).toContainText("tax 520");
  await button(page, "Check again").click(); // twice in a minute: not asked again
  await expect(page.locator("#undo")).toContainText("up to date");
  expect(await calls(page, "fetch_tax_page")).toHaveLength(1);
});

test("the production tree: made, plundered and bought, sent to the shoppes as reminders", async ({ page }) => {
  await business(page);
  await addShoppe(page, "Test Weavery", "Weavery", WAGES);
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await addShoppe(page, "Test Potions", "Apothecary", WAGES);
  await page.locator(".bz-nav [data-page=recipes]").click();
  await button(page, "Black cloth").click();
  await expect(page.locator(".tree")).toContainText("Kraken's ink");
  await expect(page.locator(".tn-box", { hasText: "Hemp" }).first()).toContainText("price not set");
  const change = (path: string) => page.locator(`[data-k="change:Black cloth/${path}"]`).click();
  await change("Hemp");
  await page.getByLabel("How many, Bought dockside").fill("0");
  await page.getByLabel("How many, Bid ticket").fill("100");
  await page.getByLabel("Paid for each, Bid ticket").fill("7");
  await button(page, "Save").click();
  await change("Kraken's blood");
  await page.getByLabel("How many, Made").fill("15");
  await page.getByLabel("How many, Plundered").fill("5");
  await button(page, "Save").click();
  await change("Kraken's blood/Kraken's ink");
  await page.getByLabel("Paid for each, Bought dockside").fill("650");
  await button(page, "Use this every time").click();
  await expect(page.locator("#undo")).toContainText("from now on");
  // Hemp 700, ink 300 × 650, the blood's labor 60 × 10 + 30 × 20, the cloth's 50 × (10 + 20 + 30)
  await expect(page.locator(".hk div").first()).toContainText("199,900");
  await expect(page.locator(".hk div").nth(1)).toContainText("1,999");
  await button(page, "Send reminders").click();
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await expect(cell(page, "Test Potions")).toContainText("1 to order");
  await cell(page, "Test Potions").getByRole("button", { name: "Open" }).click();
  await button(page, "Orders").click();
  await expect(page.locator(".hp", { hasText: "To order" })).toContainText("Order 15 Kraken's blood");
  await expect(page.locator(".hp", { hasText: "To order" })).toContainText("get 300 Kraken's ink first");
  await button(page, "Ordered").click();
  await expect(page.locator(".hp", { hasText: "To order" })).toHaveCount(0);
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".hp", { hasText: "To order" })).toBeVisible();
});

test("staff: badges, labor and never more than three jobs", async ({ page }) => {
  await business(page, { "emerald:Testmate": '<table><tr><td><img alt="Distilling"></td><td>Broad/<b>Distinguished</b></td></tr></table>' });
  for (const n of ["First Shoppe", "Second Shoppe", "Third Shoppe", "Fourth Shoppe"]) { await page.locator(".bz-nav [data-page=shoppes]").click(); await addShoppe(page, n, n.startsWith("Third") ? "Tailor" : "Distillery"); }
  await page.locator(".bz-nav [data-page=staff]").click();
  await button(page, "Add staff").first().click();
  await page.getByLabel("Pirate", { exact: true }).fill("testmate");
  await page.getByLabel("Badge dusts on").fill(day(-1));
  for (const n of ["First Shoppe", "Second Shoppe", "Third Shoppe"]) await page.getByLabel("Add a job").selectOption({ label: n });
  await expect(page.getByLabel("Add a job")).toHaveCount(0);
  // One level and one renew day for each puzzle, whatever the shoppe
  await page.getByLabel("Weaving labor").selectOption("expert");
  await expect(page.getByLabel("Renew labor by, Weaving")).toHaveCount(0); // no job at a weavery
  await button(page, "Read from their pirate page").click();
  await expect(page.locator(".bz-form")).toContainText("Done. Save to keep them");
  await expect(page.getByLabel("Distilling labor")).toHaveValue("skilled");
  await expect(page.getByLabel("Weaving labor")).toHaveValue("expert"); // not on the page: stays
  await page.getByLabel("Renew labor by, Distilling").fill(day(2));
  await button(page, "Save").click();
  await expect(cell(page, "Testmate")).toContainText("3 of 3");
  await expect(cell(page, "Testmate").locator(".chip")).toHaveText(["First ShoppeSkilled", "Second ShoppeSkilled", "Third Shoppe", "WeavingExpert"]);
  await expect(cell(page, "Testmate")).toContainText("Dusted");
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await expect(cell(page, "First Shoppe")).toContainText("Testmate's badge has dusted");
  await expect(cell(page, "Fourth Shoppe")).toContainText("Not set up yet");
  await cell(page, "First Shoppe").getByRole("button", { name: "Open" }).click();
  await button(page, "Settings").click();
  await button(page, "Edit").click();
  await button(page, "Delete this shoppe").click();
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect(cell(page, "First Shoppe")).toContainText("badge has dusted"); // the job came back with it
});

for (const [ocean, jobs, badge] of [["obsidian", "0 of 6", 1], ["cerulean", "0 of 3", 0]] as const) {
  test(`staff on ${ocean}: ${jobs} jobs, ${badge ? "with" : "without"} badges`, async ({ page }) => {
    await fakeNative(page, { settings: { ivt_business_window: `pengybr@${ocean}` } });
    await page.goto("/business.html");
    await expect(page.locator("body[data-ready]")).toBeAttached();
    await page.locator(".bz-nav [data-page=staff]").click();
    await button(page, "Add staff").first().click();
    await expect(page.getByLabel("Has a labor badge")).toHaveCount(badge);
    await page.getByLabel("Pirate", { exact: true }).fill("Testmate");
    await button(page, "Save").click();
    await expect(cell(page, "Testmate")).toContainText(jobs);
    await expect(page.locator("th", { hasText: "Badge dusts" })).toHaveCount(badge);
  });
}

test("a paint of the month says when it can be ordered, and an estate agent is never a stall", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
  await business(page);
  await addShoppe(page, "Test Potions", "Apothecary", WAGES);
  await button(page, "Settings").click();
  await expect(page.locator(".hp", { hasText: "Most labor" })).toContainText("10 hours, every hour");
  await button(page, "Costs").click();
  await page.getByLabel("Find a product").fill("n paint");
  await expect(page.locator(".hp", { hasText: "Waiting for a price" })).toContainText("Brown paint");
  await page.getByLabel("Find a product").fill("a paint");
  await expect(page.locator(".hp", { hasText: "Waiting for a price" })).toContainText("Aqua paint");
  await expect(page.locator("#page")).not.toContainText("Banana paint"); // not in March
  await page.locator(".bz-nav [data-page=recipes]").click();
  await page.getByLabel("What to make").fill("Banana paint");
  await page.getByLabel("What to make").press("Enter");
  await expect(page.locator("#page")).toContainText("Banana paint is a limited edition, and it can't be ordered right now");
  await expect(page.locator("#page")).toContainText("sales tax isn't counted");
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await button(page, "Add shoppe").click();
  await page.getByLabel("Name", { exact: true }).fill("Land Ahoy");
  await page.getByLabel("Type", { exact: true }).last().selectOption("Estate agent");
  await page.getByLabel("Size").selectOption("small");
  await button(page, "Save").click();
  await expect(page.locator(".bz-form")).toContainText("An estate agent can't be a stall");
});

test("somebody with two jobs: the better-paying shoppe gets their hours first", async ({ page }) => {
  await business(page);
  await addShoppe(page, "Low Loom", "Weavery", WAGES);
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await addShoppe(page, "High Loom", "Weavery", { "basic labor": "15", "skilled labor": "25", "expert labor": "45" });
  await button(page, "Staff").click();
  await button(page, "Add staff").click();
  await page.getByLabel("Pirate", { exact: true }).fill("Testmate");
  await page.getByLabel("Deluxe badge").check();
  await expect(page.getByLabel("Has a labor badge")).toBeChecked();
  await page.getByLabel("Add a job").selectOption({ label: "Low Loom" });
  await button(page, "Save").click();
  await expect(cell(page, "Testmate")).toContainText("here first, best pay");
  await expect(page.locator("#page")).toContainText("You can count on 72 hours of labor a day, of the 360");
  await page.getByLabel("Switch shoppe").selectOption({ label: "Low Loom" });
  await expect(cell(page, "Testmate")).toContainText("after High Loom, which pays more");
  await expect(page.locator("#page")).toContainText("You can count on 0 hours");
  // A second deluxe badge at a small stall is more than it can use
  await button(page, "Settings").click();
  await button(page, "Edit").last().click();
  await page.getByLabel("Size").selectOption("small");
  await button(page, "Save").click();
  await button(page, "Staff").click();
  for (const n of ["Matey", "Mateyo"]) {
    await button(page, "Add staff").click();
    await page.getByLabel("Pirate", { exact: true }).fill(n);
    await page.getByLabel("Deluxe badge").check();
    await button(page, "Save").click();
  }
  await expect(page.locator(".hp", { hasText: "More labor than it can use" })).toContainText("48 hours a day to spare");
  await expect(page.locator(".hp", { hasText: "More labor than it can use" })).toContainText("Room for more: High Loom (288 hours a day)");
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await expect(cell(page, "Low Loom")).toContainText("48 hours of labor a day more than it can use");
});

test("opening a shoppe updates its staff's levels, once a day", async ({ page }) => {
  await business(page, { "emerald:Testmate": '<table><tr><td><img alt="Weaving"></td><td>Broad/<b>Renowned</b></td></tr></table>' });
  await addShoppe(page, "Test Weavery", "Weavery");
  await button(page, "Staff").click();
  await button(page, "Add staff").click();
  await page.getByLabel("Pirate", { exact: true }).fill("Testmate");
  await page.getByLabel("Weaving labor").selectOption("skilled");
  await button(page, "Save").click();
  await expect(page.locator("#undo")).toContainText("Testmate is now expert at Weaving");
  await expect(cell(page, "Testmate")).toContainText("Expert");
  await page.reload();
  await button(page, "Open").click();
  await button(page, "Staff").click();
  await expect(cell(page, "Testmate")).toContainText("Expert");
  await page.waitForTimeout(300);
  expect(await calls(page, "fetch_pirate_page")).toHaveLength(0); // read today already
});

const ORDERS: Row[] = Array.from({ length: 50 }, (_, i) => ({ buyer: i % 3 ? "Test Forge" : "Testmate", item: i % 2 ? "Large cannon balls" : "Small cannon balls", qty: i % 5 ? "1,000" : "250", last: i < 20 ? "Dec 23 2:14 AM" : "Not started", ready: i < 10 ? "Ready" : i < 20 ? "8 hours" : "A long time", escrow: i < 10 ? "0" : "40,400" }));
const FORGE: Drawn = { shoppe: "Test Forge", trade: "Iron Monger", owner: "Testmate", managers: ["Pengybr", "Marrowind"], tax: ["Weekly tax:", "7,250", "Due in 5 days."] };

test("watching the game reads the orders, also after scrolling, and nothing when no shoppe is open", async ({ page }) => {
  test.slow();
  const errors = await business(page);
  await page.click("#watch");
  await expect(page.locator("#watch-text")).toContainText("Click on the game to go on");
  await drawGame(page, { ...FORGE });
  await expect(page.locator("#watch-text")).toContainText("New shoppe found", { timeout: 40_000 }); // by its panel alone: it's managed by the pirate being played
  await drawGame(page, { ...FORGE, shoppe: "Somebody Else's", owner: "Stranger", managers: [] });
  await expect(page.locator("#watch-text")).toContainText("Somebody Else's, which isn't on your list", { timeout: 40_000 });
  await expect(page.locator("#page")).not.toContainText("yours?");
  await drawGame(page, { ...FORGE, rows: ORDERS, total: "1,616,000" });
  await expect(page.locator("#page")).toContainText("Is Test Forge yours?", { timeout: 40_000 });
  await button(page, "Add it").click();
  await expect(page.locator("#undo")).toContainText("34 of 50 orders");
  await drawGame(page, { ...FORGE, rows: ORDERS, first: 16, total: "1,616,000" });
  await expect(page.locator("#undo")).toContainText("50 orders. They add up to the game's own total", { timeout: 40_000 });
  await expect(page.locator(".hk div").first()).toContainText("10");
  await expect(cell(page, "Large cannon balls").first()).toBeVisible();
  await button(page, "Settings").click();
  await expect(page.locator("#page")).toContainText("Marrowind");
  await expect(page.locator(".hp", { hasText: "Weekly rent" })).toContainText("7,250");
  // In a puzzle it doesn't even take a picture
  const asked = () => page.evaluate(() => (window as any).__calls.filter(([c]: [string]) => c === "game_picture").length);
  await page.evaluate(() => localStorage.setItem("ivt_in_puzzle", "1"));
  await expect(page.locator("#watch-text")).toHaveText("Paused while you're in a puzzle.");
  let before = await asked();
  await page.waitForTimeout(2500);
  expect(await asked()).toBe(before);
  await page.evaluate(() => localStorage.removeItem("ivt_in_puzzle"));
  await expect.poll(asked).toBeGreaterThan(before);
  await page.click("#watch");
  await expect(page.locator("#watch")).toHaveText("Watch the game");
  before = await asked();
  await page.waitForTimeout(2500);
  expect(await asked()).toBe(before);
  expect(errors).toEqual([]);
});

test("orders go on being read with your crew on the wheel, also twenty that are exactly the same", async ({ page }) => {
  test.slow();
  const errors = await business(page), same = Array.from({ length: 55 }, (_, i): Row => ({ buyer: "Test Forge", item: "Large cannon bal...", qty: "1,000", last: i < 12 ? `Dec ${i + 11} 5:26 AM` : i === 12 ? "Dec 27 8:31 PM" : "Not started", ready: i < 12 ? "Ready" : "A long time", escrow: i < 12 ? "0" : "40,400" })), all = { ...FORGE, rows: same, total: "1,737,200" };
  await page.click("#watch");
  // Not seen yet which shoppe it is: nothing to go by
  await drawGame(page, { ...all, crew: true });
  await expect(page.locator("#watch-text")).toContainText("can't see which shoppe this is", { timeout: 40_000 });
  await drawGame(page, all);
  await button(page, "Add it").click({ timeout: 40_000 });
  await expect(page.locator("#undo")).toContainText("34 of 55 orders");
  for (const first of [5, 11, 16]) { await drawGame(page, { ...all, first, crew: true }); await page.waitForTimeout(700); }
  await drawGame(page, { ...all, first: 21, crew: true });
  await expect(page.locator("#undo")).toContainText("55 orders. They add up to the game's own total", { timeout: 40_000 });
  // You walked off with your crew on the wheel: it could be any shoppe now
  await drawGame(page, { ...FORGE, scene: true, crew: true });
  await page.waitForTimeout(1500);
  await drawGame(page, { ...all, rows: same.slice(0, 40), crew: true });
  await expect(page.locator("#watch-text")).toContainText("can't see which shoppe this is", { timeout: 40_000 });
  expect(errors).toEqual([]);
});

test("add my shoppes: found on the pirate's page, only the ticked ones, and not twice", async ({ page }) => {
  test.slow(); // pages are read six seconds apart
  await business(page, { "emerald:Pengybr": MY_SHOPPES, "emerald:Testmate": "<p>nothing</p>" });
  await button(page, "Add my shoppes").click();
  await expect(page.locator(".bz-form .bz-line")).toHaveCount(4);
  await button(page, "Add them").click();
  await expect(page.locator(".shop")).toHaveCount(4);
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".shop")).toHaveCount(0);
  await button(page, "Add my shoppes").click();
  await expect(page.locator(".bz-form .bz-line")).toHaveCount(4, { timeout: 15_000 });
  await expect(page.locator(".bz-form .bz-line").nth(2)).toContainText("Iron monger · Sayers Rock · Manager");
  await page.getByLabel("Fire on Ice & Steel").uncheck();
  await button(page, "Add them").click();
  await expect(page.locator(".shop")).toHaveCount(3);
  await expect(page.locator(".shop", { hasText: "Test Potions" })).toContainText("Admiral · Owner");
  await button(page, "Add my shoppes").click();
  await expect(page.locator(".bz-form .bz-line")).toHaveCount(1, { timeout: 15_000 }); // the one left out
  await expect(page.locator(".bz-form")).toContainText("3 more are here already");
  await page.getByLabel("Pirate", { exact: true }).fill("nobody");
  await button(page, "Look up").click();
  await expect(page.locator(".bz-form")).toContainText("Couldn't read Nobody's page", { timeout: 20_000 });
  await button(page, "Close").click();
});

test("a pasted picture of the Wages page: what the shoppe pays, not what it charges", async ({ page }) => {
  test.slow();
  await business(page);
  await addShoppe(page, "Test Forge", "Iron monger");
  const url = await drawGame(page, { ...FORGE, wages: { pay: ["21", "34", "8"], charge: ["35", "45", "60"] } });
  await page.evaluate(async (u) => { const d = new DataTransfer(); d.items.add(new File([await (await fetch(u)).blob()], "x.png", { type: "image/png" })); document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true })); }, url);
  await expect(page.locator("#undo")).toContainText("Wages: 21 basic, 34 skilled, 8 expert", { timeout: 40_000 });
  await button(page, "Settings").click();
  await expect(page.locator("#page")).toContainText("21 basic, 34 skilled, 8 expert");
});

test("wages: changed on the Staff page, who was there keeps theirs, and one pirate can have their own", async ({ page }) => {
  await business(page);
  await addShoppe(page, "Test Forge", "Iron monger");
  await button(page, "Staff").click();
  await page.getByLabel("Basic labor at Test Forge, an hour").fill("10");
  await page.getByLabel("Basic labor at Test Forge, an hour").press("Tab");
  await expect(page.locator("#undo")).toContainText("wages are saved");
  await button(page, "Add staff").click();
  await page.getByLabel("Pirate", { exact: true }).fill("testmate");
  await page.getByLabel("Notes", { exact: true }).fill("Pengybr's alt");
  await button(page, "Save").click();
  await expect(cell(page, "Testmate")).toContainText("Pengybr's alt");
  await expect(cell(page, "Testmate")).not.toContainText("their own pay");
  await expect(page.locator("#page")).toContainText("Everyone here already gets what the shoppe pays.");
  // The shoppe pays more now: only somebody who takes the job again gets it
  await page.getByLabel("Basic labor at Test Forge, an hour").fill("15");
  await page.getByLabel("Basic labor at Test Forge, an hour").press("Tab");
  await expect(page.locator("#undo")).toContainText("One pirate already there keeps the pay");
  await expect(cell(page, "Testmate")).toContainText("10their own pay");
  await expect(page.locator("#page")).not.toContainText("Everyone here already gets");
  if (process.env.PAY_SHOTS) await page.screenshot({ path: `${process.env.PAY_SHOTS}/pay-button.png`, fullPage: true });
  await button(page, "Pay everyone the same").click();
  await expect(page.locator("#undo")).toContainText("Everyone at Test Forge gets what the shoppe pays now");
  await expect(cell(page, "Testmate")).not.toContainText("their own pay");
  // By hand, from the page with everyone
  await page.locator(".bz-nav [data-page=staff]").click();
  await expect(cell(page, "Testmate").locator(".chip .pay")).toHaveText("15");
  await cell(page, "Testmate").getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Basic labor at Test Forge, their own pay").fill("a lot");
  await button(page, "Save").click();
  await expect(page.locator(".bz-form")).toContainText("Use whole numbers for the pay");
  await page.getByLabel("Basic labor at Test Forge, their own pay").fill("22");
  await button(page, "Save").click();
  await expect(cell(page, "Testmate").locator(".chip .pay")).toHaveText("22");
  await expect(page.getByLabel("Basic labor at Test Forge, an hour")).toHaveValue("15");
  // The same button is there too, and it can be undone
  await expect(page.locator("#page")).toContainText("Testmate has their own pay at Test Forge, and Costs count that.");
  await button(page, "Pay everyone the same").click();
  await expect(cell(page, "Testmate").locator(".chip .pay")).toHaveText("15");
  await expect(button(page, "Pay everyone the same")).toHaveCount(0);
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect(cell(page, "Testmate").locator(".chip .pay")).toHaveText("22");
  for (const width of [480, 1180]) {
    await page.setViewportSize({ width, height: 860 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `at ${width}`).toBeLessThanOrEqual(0);
    if (process.env.PAY_SHOTS) await page.screenshot({ path: `${process.env.PAY_SHOTS}/pay-${width}.png`, fullPage: true });
  }
  // Costs go by it
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await button(page, "Open").click();
  await button(page, "Costs").click();
  await expect(page.locator("#page")).toContainText("on average: 22 basic");
  // The recipe says so too: 2 basic hours at what the pirate gets
  await page.locator(".bz-nav [data-page=recipes]").click();
  await page.locator(".pick-item", { hasText: "Large cannon balls" }).click();
  await page.getByLabel("How many", { exact: true }).fill("10"); await page.keyboard.press("Tab");
  const labor = page.locator("#recipe-labor");
  await expect(labor.locator("tr", { hasText: "Basic" }).locator("td")).toHaveText(["Basic", "2", "22", "44"]);
  await expect(labor).toContainText("the average of the staff at Test Forge");
  await expect(labor).toContainText("15 for basic");
  await page.locator(".bz-nav [data-page=shoppes]").click();
  if (!(await button(page, "Costs").count())) await button(page, "Open").click();
  await button(page, "Costs").click();
  await button(page, "Pay everyone the same").click();
  await expect(page.locator("#page")).not.toContainText("on average: 22 basic");
});

test("prices typed on the Costs tab, and a shoppe deleted from its card with a second click", async ({ page }) => {
  await business(page);
  await addShoppe(page, "Test Forge", "Iron monger");
  await button(page, "Costs").click();
  for (const l of ["Basic", "Skilled", "Expert"]) { await page.getByLabel(`${l} labor at Test Forge, an hour`).fill("10"); await page.keyboard.press("Tab"); await expect(page.locator("#undo")).toContainText("saved"); if (l !== "Expert") await expect(page.getByLabel(`${l} labor at Test Forge, an hour`)).toHaveValue("10"); }
  await expect(page.locator(".hp", { hasText: "Waiting for a price" })).toBeVisible();
  const prices = page.locator(".hp", { hasText: "What you pay for materials" }), left = prices.locator('input[data-k^="price:"]');
  // One color of a kind is enough, so some prices take several lines off the list
  const waiting = page.locator(".hp", { hasText: "Waiting for a price" });
  const all = await left.count();
  await page.getByLabel("Your own price for Iron").fill("5"); await page.getByLabel("Your own price for Iron").press("Enter");
  await expect(prices).toContainText("Only what's missing");
  await expect(left).toHaveCount(all); // the ones with a price stay in the list
  await button(page, "Only what's missing").click();
  for (let n = await left.count(); await waiting.count(); n = await left.count()) {
    await left.first().fill("5"); await left.first().press("Enter");
    await expect.poll(async () => (await waiting.count()) === 0 || (await left.count()) < n).toBe(true);
  }
  await expect(page.locator(".hp", { hasText: "Waiting for a price" })).toHaveCount(0);
  await expect(page.locator("tr", { hasText: "Large cannon balls" })).toBeVisible();
  // Emptied: it's missing again
  await page.getByLabel("Your own price for Iron").fill("");
  await page.getByLabel("Your own price for Iron").press("Enter");
  await expect(page.locator(".hp", { hasText: "Waiting for a price" })).toBeVisible();
  await button(page, "‹ All shoppes").click();
  await page.getByRole("button", { name: "Delete Test Forge" }).click();
  await expect(cell(page, "Test Forge")).toBeVisible();
  await page.getByRole("button", { name: "Click again to delete Test Forge" }).click();
  await expect(page.locator("#undo")).toContainText("Test Forge deleted");
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect(cell(page, "Test Forge")).toBeVisible();
});

test("a pasted picture of the Staff page adds everyone, their labor and what it pays", async ({ page }) => {
  test.slow();
  await business(page);
  await addShoppe(page, "Test Forge", "Iron monger");
  const url = await drawGame(page, { ...FORGE, staff: { names: ["Lizzybeth", "Marrowind", "Testmate"], open: "Marrowind", wages: ["30", "40", "60"], can: [true, true, false], throughput: 15 } });
  await page.evaluate(async (u) => { const d = new DataTransfer(); d.items.add(new File([await (await fetch(u)).blob()], "x.png", { type: "image/png" })); document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true })); }, url);
  await expect(page.locator("#undo")).toContainText("3 staff, and what Marrowind can do and earns", { timeout: 40_000 });
  await button(page, "Staff").click();
  await expect(cell(page, "Marrowind")).toContainText("Skilled");
  await expect(cell(page, "Marrowind")).toContainText("30 / 40their own pay");
  await expect(cell(page, "Testmate")).toContainText("Labor not set");
  await expect(page.locator(".bz-title").last()).toContainText("up to 15 labor an hour");
});

test("nothing is cut off, wide or on a narrow window", async ({ page }) => {
  await business(page);
  await addShoppe(page, "A Shoppe With Quite A Long Name Indeed", "Weavery", { ...WAGES, "Rent due on": day(1) });
  await page.locator(".bz-nav [data-page=recipes]").click();
  await button(page, "Black cloth").click();
  await page.locator('[data-k="change:Black cloth/Hemp"]').click();
  for (const width of [1180, 480]) {
    await page.setViewportSize({ width, height: 860 });
    for (const where of ["recipes", "shoppes", "staff"]) {
      await page.locator(`.bz-nav [data-page=${where}]`).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${where} at ${width}`).toBeLessThanOrEqual(0);
    }
    await page.locator(".bz-nav [data-page=shoppes]").click();
    await button(page, "Open").click();
    for (const tab of ["Overview", "Orders", "Staff", "Restock", "Costs"]) {
      await button(page, tab).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${tab} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test("the main window: Shoppes beside Pillage and SMH, with what needs you", async ({ page, context }) => {
  await fakeNative(page, { windows: [PENGYBR] });
  await page.goto("/");
  await toMode(page, "shoppes");
  await expect(page.locator("#shoppes-none")).toBeVisible();
  await expect(page.locator("[data-tab=pillage]")).toBeHidden();
  await page.click("#shoppes-open");
  expect(await page.evaluate(() => (window as any).__calls.some(([c]: [string]) => c === "open_business_window"))).toBe(true);
  expect(await page.evaluate(() => localStorage.getItem("ivt_business_window"))).toBe("pengybr@emerald");
  const other = await context.newPage();
  await other.addInitScript(() => sessionStorage.setItem("__seeded", "1")); // keeps what the first window saved
  await business(other);
  await addShoppe(other, "Test Forge", "Iron monger", { "Weekly rent": "5,000", "Rent due on": day(1), "PoE in the coffers": "100" });
  await expect(page.locator("#shoppes-due")).toContainText("Rent due tomorrow");
  await expect(page.locator("#shoppes-badge")).toHaveText("1");
  await toMode(page, "pillage");
  await expect(page.locator("#tab-pillage")).toBeVisible();
  await expect(page.locator("#mode-dot")).toBeVisible();
  for (const width of [360, 280]) {
    await page.setViewportSize({ width, height: 700 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});

test("in a short window, the shoppes tab shows its buttons without scrolling, with a small fix waiting too", async ({ page }) => {
  await page.setViewportSize({ width: 563, height: 598 });
  await fakeNative(page, { fixWaiting: 3 });
  await page.goto("/");
  await expect(page.locator("#update-banner")).toBeVisible({ timeout: 12_000 });
  await page.click("#mode-btn");
  await page.click("#mode-shoppes");
  for (const id of ["#shoppes-watch", "#shoppes-open"]) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
});

test("setup asks what Barnacle is for, and shoppes alone need no chat log", async ({ page }) => {
  await fakeNative(page, { showGuide: true });
  await page.goto("/");
  await page.getByRole("button", { name: "Shoppes and stalls" }).click();
  await expect(page.locator("#guide-step")).toHaveText("Setup · step 1 of 4");
  await page.click("#guide-next");
  await expect(page.locator("#guide-body")).toContainText("only while you have Watch the game on");
  await page.click("#guide-next");
  await expect(page.locator("#guide-title")).not.toHaveText("Your chat log");
  await page.click("#guide-next");
  await page.click("#guide-next");
  await expect(page.locator("#tab-shoppes")).toBeVisible();
});

test("a shoppe goes on the pirate page from its own page, with what it sells and that it's hiring", async ({ page }) => {
  const errors = await business(page);
  await addShoppe(page, "Test Forge", "Iron monger");
  await button(page, "Settings").click();
  const card = page.locator(".hp", { hasText: "On your pirate page" }), kept = () => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_pages") ?? "{}")["pengybr@emerald"]);
  await button(page, "Make my page").click();
  expect(await calls(page, "open_page_window")).toHaveLength(1);
  await page.evaluate(() => localStorage.setItem("ivt_pages", JSON.stringify({ "pengybr@emerald": { on: true, look: { order: ["month", "shoppes"], on: ["month"], picture: "cheer", colour: "sea", motto: "" }, shoppes: {} } })));
  await paste(page, PRICES);
  await card.getByRole("switch", { name: "Show on Pengybr's page" }).check();
  await card.getByLabel("About Test Forge").fill("Cannon balls all day");
  await card.getByLabel("Now hiring").check();
  await expect(card.getByLabel("Something it sells").locator("option")).toHaveText(["Pick something it sells", "Large cannon balls"]); // not the iron it buys
  await card.getByLabel("Something it sells").selectOption("Large cannon balls");
  await expect(card).toContainText("60 PoE");
  expect(await kept()).toMatchObject({ turnOn: true, look: { on: ["month", "shoppes"] }, shoppes: { "Test Forge|Iron monger": { about: "Cannon balls all day", hiring: true, sells: ["Large cannon balls"], prices: true } } });
  await button(page, "Edit").first().click();
  await page.getByLabel("Name", { exact: true }).fill("Better Forge");
  await button(page, "Save").click();
  await expect(page.locator(".hero h1")).toContainText("Better Forge");
  expect(Object.keys((await kept()).shoppes)).toEqual(["Better Forge|Iron monger"]);
  await button(page, "Edit").first().click();
  await button(page, "Delete this shoppe").click();
  await expect(page.locator("#undo")).toContainText("deleted");
  expect((await kept()).shoppes).toEqual({});
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => Object.keys((await kept()).shoppes)).toEqual(["Better Forge|Iron monger"]);
  expect(errors).toEqual([]);
});

test("a shipyard's costs have every ship, also the one of the month, without a selling price", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 25, 12));
  await business(page);
  await addShoppe(page, "Test Anchor", "Shipyard", WAGES);
  await button(page, "Costs").click();
  for (const [item, own] of [["Iron", "14"], ["Wood", "19"], ["Sail cloth", "35"]]) { const i = page.getByLabel(`Your own price for ${item}`, { exact: true }); await expect(async () => { await i.fill(own); await i.press("Enter"); await expect(page.locator("tr", { has: i }).locator("td").nth(2)).toHaveText(own, { timeout: 1000 }); }).toPass(); }
  await expect(cell(page, "Junk").first()).toBeVisible();
  await expect(cell(page, "Grand Frigate").first()).toBeVisible();
  await expect(page.locator("#page")).toContainText("Limited Edition: Sloop (Yuletide Class)");
  await expect(page.locator("#page")).toContainText("These aren't sold on the dock");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/shipyard.png`, fullPage: true });
});

test("made to order: the pasted Products list, an order's price, and picking colors", async ({ page }) => {
  const errors = await business(page);
  await addShoppe(page, "Test Forge", "Iron monger", WAGES);
  await paste(page, `key,Commodity,On hand,Enabled: Buy/price,Buy/price,Enabled: Sell/price,Sell/price,"Enabled: Use/""cost"" ","Use/""cost"" ",Min stock,Max stock
iron,Iron,400,1,10,0,0,1,12,500,1000
wood,Wood,900,1,5,0,0,1,6,100,1000
masuyite,Masuyite,9,1,100,0,0,1,120,0,0
enamel_red,Red enamel,9,1,20,0,0,1,25,0,0
enamel_black,Black enamel,9,1,90,0,0,1,95,0,0
large_cannon_balls,Large cannon balls,2000,0,0,1,60,0,0,0,5000`);
  await expect(page.locator("#undo")).toContainText("Prices and stock");
  await paste(page, `key,Product,Enabled,Price adjustment
commodity.cannonballs.large,Large cannon balls,true,400
product.sword.cutlass,Cutlass,true,1000
product.sword.fencing,Foil,false,-20
product.sword.new,Plasma cutter,true,0`);
  await expect(page.locator("#undo")).toContainText("4 products, 3 of them for sale");
  await drawGame(page, { shoppe: "Test Forge", trade: "Iron monger", owner: "Pengybr", managers: [], tax: [], wages: { pay: ["25", "30", "50"], charge: ["30", "40", "60"] } });
  await page.click("#watch");
  await button(page, "Costs").click();
  const made = page.locator(".hp", { hasText: "Made to order" }), row = made.locator("tr", { hasText: "Cutlass" });
  // Iron 3, Masuyite 2 and 4 enamel at Use/cost, 10 basic and 20 skilled hours at what's charged, and 1,000 on top
  await expect(row).toContainText(String((36 + 240 + 100 + 300 + 800 + 1000).toLocaleString("en-US")), { timeout: 30_000 });
  await expect(made.locator("tr", { hasText: "Foil" })).toContainText("Switched off in the game");
  await expect(page.locator(".hp", { hasText: "New in the game" })).toContainText("Plasma cutter");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/forge.png`, fullPage: true });
  await page.getByLabel("Show", { exact: true }).selectOption("on");
  await expect(made.locator("tr", { hasText: "Foil" })).toHaveCount(0);
  await page.getByLabel("Find a product").pressSequentially("cutl");
  await expect(page.getByLabel("Find a product")).toBeFocused();
  await expect(page.locator("#page")).toContainText("1 of ");
  await row.getByRole("button", { name: "Open recipe" }).click();
  await expect(page.locator(".tree")).toContainText("Sword enamel, first color");
  await page.getByLabel("First color").selectOption("red");
  await page.getByLabel("Second color").selectOption("black");
  await expect(page.locator(".tree")).toContainText("Black enamel");
  await expect(page.locator(".tree")).not.toContainText("Sword enamel");
  await expect(page.locator(".hero h1, .hero-side h1").first()).toContainText("Cutlass (red, black)");
  // What's paid and what's charged stand apart, and only what's paid is in the cost
  const labor = page.locator("#recipe-labor");
  await expect(labor.locator("tr", { hasText: "Basic" }).locator("td")).toHaveText(["Basic", "10", "25", "250", "30"]);
  await expect(labor.locator("tr", { hasText: "Skilled" }).locator("td")).toHaveText(["Skilled", "20", "30", "600", "40"]);
  await expect(labor.locator("tr", { hasText: "Expert" })).toHaveCount(0);
  await expect(labor.locator("h2")).toContainText("850");
  await expect(labor).toContainText("What you pay is what Test Forge pays its staff");
  await expect(page.locator(".hp", { has: page.getByRole("heading", { name: /What an order.*costs others/ }) })).toContainText((36 + 240 + 50 + 190 + 300 + 800 + 1000).toLocaleString("en-US"));
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/cutlass.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("the server's limited editions show in a shipyard's costs without an update, also one this version doesn't know", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2027, 2, 10, 12));
  await fakeNative(page, { limited: { on: ["Limited Edition: Sloop (Alice Class)", "Limited Edition: Dhow (Meteor Class)"], recipes: [["Limited Edition: Dhow (Meteor Class)", { Iron: 125, Wood: 150 }, 200, 125, 50]] }, settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await addShoppe(page, "Test Yard", "Shipyard", WAGES);
  await button(page, "Costs").click();
  const find = page.getByLabel("Find a product"), shown = page.locator("#page");
  await find.fill("class)");
  await expect(shown).toContainText("Alice Class");
  await expect(shown).toContainText("Meteor Class");
  await expect(shown).not.toContainText("Yuletide");
  await page.locator(".bz-nav [data-page=recipes]").click();
  await page.getByLabel("What to make").fill("Limited Edition: Dhow (Meteor Class)");
  await page.getByLabel("What to make").press("Enter");
  await expect(shown).toContainText("it can be ordered now, and not for long");
});
