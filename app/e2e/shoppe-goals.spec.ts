// Barnacle for Business, 2.0.0-beta.3: goals, changing things by hand, filters, bid tickets, and the small window beside the game.
import { expect, test, type Page } from "@playwright/test";
import { fakeNative } from "./fake-native";
import { drawGame } from "./business-seed";
import { seedGoals, seedShoppes } from "./shoppe-world";

const button = (page: Page, name: string | RegExp) => page.locator("#page").getByRole("button", { name, exact: typeof name === "string" });
const card = (page: Page, title: string) => page.locator(".hp", { has: page.locator("h2", { hasText: title }) });
const undo = (page: Page) => page.locator("#undo").getByRole("button", { name: "Undo" }).click();
async function world(page: Page, goals = false) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(seedShoppes);
  if (goals) await page.evaluate(seedGoals);
  await page.reload();
  await expect(page.locator(".shop")).toHaveCount(3);
  return errors;
}
const openShoppe = async (page: Page, name: string, tab: string) => { await page.locator(".shop", { hasText: name }).getByRole("button", { name: "Open" }).click(); await page.locator(".bz-tabs").getByRole("button", { name: tab, exact: true }).click(); };

test("goals: made, counted, changed and deleted, on their own page and in the shoppe", async ({ page }) => {
  const errors = await world(page);
  await page.click(".bz-nav [data-page=goals]");
  await expect(page.locator(".empty")).toContainText("No goals yet");
  await button(page, "New goal").click();
  await button(page, "Save").click();
  await expect(page.getByRole("alert")).toHaveText("Give it a name.");
  await page.getByLabel("Name", { exact: true }).fill("Blockading");
  await page.getByLabel("What you need").fill("large cannon");
  await page.getByRole("option", { name: "Large cannon balls" }).click();
  await page.getByLabel("How many").fill("1,000");
  await button(page, "Save").click();
  await expect(page.getByRole("alert")).toHaveText("Pick at least one shoppe that helps.");
  await page.getByLabel("The Stubborn Anvil").check();
  await button(page, "Save").click();
  // 340 in the hold and 200 being made for the owner; the ones for other pirates don't count
  const g = card(page, "Blockading");
  await expect(g).toContainText("340 of 1,000");
  await expect(g).toContainText("200 being made · 460 still to order");
  await g.getByRole("button", { name: "Plan the 460" }).click();
  await expect(page.getByLabel("How many", { exact: true })).toHaveValue("460");
  await page.click(".bz-nav [data-page=shoppes]");
  await openShoppe(page, "Stubborn", "Goals");
  await expect(card(page, "Blockading")).toContainText("460 still to order");
  await card(page, "Blockading").getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("How many").fill("300");
  await button(page, "Save").click();
  await expect(card(page, "Blockading")).toContainText("Done! You have all of it.");
  await page.reload();
  await openShoppe(page, "Kelp", "Goals");
  await expect(page.locator(".empty")).toContainText("No goals yet");
  await page.click(".bz-nav [data-page=goals]");
  await card(page, "Blockading").getByRole("button", { name: "Edit" }).click();
  await button(page, "Delete this goal").click();
  await expect(card(page, "Blockading")).toHaveCount(0);
  await undo(page);
  await expect(card(page, "Blockading")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a deleted shoppe leaves its goals, and Undo puts it back in them", async ({ page }) => {
  await world(page, true);
  await page.getByRole("button", { name: "Delete The Stubborn Anvil" }).click();
  await page.getByRole("button", { name: "Click again to delete The Stubborn Anvil" }).click();
  await expect(page.locator(".shop")).toHaveCount(2);
  await page.click(".bz-nav [data-page=goals]");
  await expect(card(page, "Blockading")).toContainText("Kelp and Colour · Needed by");
  await expect(card(page, "Save for an upgrade")).toHaveCount(0);
  await undo(page);
  await expect(card(page, "Blockading")).toContainText("2 shoppes");
  await expect(card(page, "Save for an upgrade")).toContainText("81,300 of 150,000");
});

test("orders, reminders, stock, prices and coffers can be changed by hand", async ({ page }) => {
  const errors = await world(page);
  await openShoppe(page, "Stubborn", "Orders");
  await button(page, "Edit").click();
  const rows = page.locator(".sheet tbody tr"), n = await rows.count();
  await rows.first().getByRole("button", { name: "Remove" }).click();
  await button(page, "Add another order").click();
  await rows.last().getByLabel("What", { exact: true }).fill("Small cannon balls");
  await rows.last().getByLabel("For").fill("Handmade");
  await rows.last().getByLabel("Quantity").fill("77");
  await rows.last().getByLabel("How far").selectOption("Ready");
  await button(page, "Save").click();
  await expect(card(page, "Ready").locator("tr", { hasText: "Handmade" })).toContainText("77");
  await button(page, "Edit").click();
  await expect(rows).toHaveCount(n);
  await expect(page.locator(".sheet").getByLabel("Hours left").nth(1)).toHaveValue(/^(8|7)$/); // "8 hours", read half an hour ago
  await button(page, "Cancel").click();
  await button(page, "Remind me to order").click();
  await page.getByLabel("What to order").fill("small cannon balls");
  await page.getByLabel("How many").fill("50");
  await button(page, "Add it").click();
  await expect(page.locator(".hp", { has: page.locator("h2", { hasText: /^To order/ }) })).toContainText("Order 50 Small cannon balls");
  await page.locator(".bz-tabs").getByRole("button", { name: "Restock" }).click();
  await button(page, "Edit").click();
  await page.getByLabel("PoE in the coffers").fill("1,234");
  await rows.first().getByLabel("Have").fill("5,000");
  await rows.first().getByLabel("Selling at").fill("");
  await button(page, "Add another thing").click();
  await rows.last().getByLabel("What", { exact: true }).fill("Hemp");
  await rows.last().getByLabel("Have").fill("12");
  await button(page, "Save").click();
  await expect(card(page, "In the hold").locator("tr", { hasText: "Large cannon balls" })).toContainText("5,000");
  await expect(card(page, "In the hold").locator("tr", { hasText: "Hemp" })).toContainText("12");
  await page.locator(".bz-tabs").getByRole("button", { name: "Overview" }).click();
  await expect(page.locator(".ov")).toContainText("1,234");
  await button(page, "Settings").click();
  await button(page, "Edit").last().click();
  await page.getByLabel("PoE in the coffers").fill("9,876");
  await button(page, "Save").click();
  await page.locator(".bz-tabs").getByRole("button", { name: "Overview" }).click();
  await expect(page.locator(".ov")).toContainText("9,876");
  expect(errors).toEqual([]);
});

test("the ledger's records can be written, changed and deleted, and pasting again doesn't bring them back", async ({ page }) => {
  const errors = await world(page);
  await openShoppe(page, "Loose Thread", "Ledger");
  const d = new Date(Date.now() - 3 * 3_600_000), when = `${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}, ${d.getHours() % 12 || 12}:00 ${d.getHours() < 12 ? "AM" : "PM"}`;
  const text = `${when}\t500\tSold 10 units of Hemp to Tidewell at Gallant Perch.\n${when}\t-300\tBought 30 units of Hemp from Tidewell at Gallant Perch.`;
  const paste = () => page.evaluate((t) => { const x = new DataTransfer(); x.setData("text/plain", t); document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: x, bubbles: true })); }, text);
  await paste();
  const list = card(page, "Every record"), tile = (i: number) => page.locator(".hk.ledger > div").nth(i).locator("b");
  await expect(tile(1)).toHaveText("500");
  await list.locator("tr", { hasText: "Sold 10" }).getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("PoE", { exact: true }).fill("700");
  await button(page, "Save").click();
  await expect(tile(1)).toHaveText("700");
  await expect(list).toContainText("(changed)");
  await list.locator("tr", { hasText: "Bought 30" }).getByRole("button", { name: "Edit" }).click();
  await button(page, "Delete this record").click();
  await expect(tile(2)).toHaveText("0");
  await paste();
  await expect(page.locator("#undo")).toContainText("you already had");
  await expect(tile(1)).toHaveText("700");
  await expect(tile(2)).toHaveText("0");
  await button(page, "Add one by hand").click();
  await page.getByLabel("What happened").selectOption("Other PoE out");
  await page.getByLabel("What for").fill("Paid a friend");
  await page.getByLabel("PoE in all").fill("50");
  await button(page, "Add it").click();
  await expect(tile(2)).toHaveText("50");
  await expect(list).toContainText("Paid a friend (by hand)");
  await expect(card(page, "What are these?")).toHaveCount(0);
  await list.locator("tr", { hasText: "Sold 10" }).getByRole("button", { name: "Edit" }).click();
  await button(page, "Back to what the game wrote").click();
  await expect(tile(1)).toHaveText("500");
  expect(errors).toEqual([]);
});

test("a recipe can be cleared, and so can the changes made to it", async ({ page }) => {
  await world(page);
  await page.evaluate(() => localStorage.setItem("ivt_business_recipes", JSON.stringify({ item: "Large cannon balls", qty: 100, chosen: { "Large cannon balls": { "Large cannon balls/Iron": [{ way: "plunder", qty: null, price: 0 }] } } })));
  await page.reload();
  await page.click(".bz-nav [data-page=recipes]");
  await expect(page.locator(".tree")).toContainText("Plundered");
  await button(page, "Clear my changes").click();
  await expect(page.locator(".tree")).not.toContainText("Plundered");
  await undo(page);
  await expect(page.locator(".tree")).toContainText("Plundered");
  await button(page, "Start over").click();
  await expect(page.locator(".tree")).toHaveCount(0);
  await expect(page.getByLabel("What to make")).toHaveValue("");
  await page.reload();
  await page.click(".bz-nav [data-page=recipes]");
  await expect(page.locator(".tree")).toHaveCount(0);
  await button(page, "Large cannon balls").click();
  await expect(page.locator(".tree")).not.toContainText("Plundered");
});

test("shoppes by island and by type", async ({ page }) => {
  await world(page);
  await page.getByLabel("Island").selectOption("Alpha Island");
  await expect(page.locator(".shop")).toHaveCount(1);
  await expect(page.locator(".shop")).toContainText("Kelp and Colour");
  await page.getByLabel("Type").selectOption("Weavery");
  await expect(page.locator(".shop")).toHaveCount(0);
  await button(page, "Show all of them").click();
  await expect(page.locator(".shop")).toHaveCount(3);
});

test("bid tickets count in the costs: written down, picked, or at a price you type", async ({ page }) => {
  const errors = await world(page);
  await openShoppe(page, "Stubborn", "Costs");
  const iron = page.locator("tr", { has: page.getByLabel("How you get Iron") });
  await expect(iron).toContainText("What this shoppe buys it for");
  await button(page, "Write down a bid ticket").click();
  await expect(page.getByLabel("What happened")).toHaveValue("bid");
  await page.getByLabel("What", { exact: true }).fill("iron");
  await page.getByLabel("How many").fill("1,000");
  await page.getByLabel("PoE in all").fill("6,500");
  await button(page, "Add it").click();
  await expect(page.locator("#undo")).toContainText("Record added");
  await expect(iron).toContainText("What this shoppe buys it for"); // it's bought on the dock too, so you say which
  await page.getByLabel("How you get Iron").selectOption("Bid ticket");
  await expect(iron).toContainText("6.5");
  await expect(iron).toContainText("Your bid tickets lately: 1,000 for 6,500");
  await page.getByLabel("Your own price for Iron").fill("4.5");
  await page.getByLabel("Your own price for Iron").press("Enter");
  await expect(iron.locator("td").nth(2)).toHaveText("4.5");
  await expect(iron).toContainText("Your own price");
  await page.getByLabel("Your own price for Iron").fill("");
  await page.getByLabel("Your own price for Iron").press("Enter");
  await expect(iron.locator("td").nth(2)).toHaveText("6.5");
  await page.click(".bz-nav [data-page=recipes]");
  await button(page, "Large cannon balls").click();
  await expect(page.locator(".tree .tn-box", { hasText: "Iron" }).last()).toContainText("Bid ticket");
  await expect(page.locator(".tree .tn-box", { hasText: "Iron" }).last()).toContainText("6.5 each");
  expect(errors).toEqual([]);
});

test("the price of your last ticket is offered, and you pick what counts", async ({ page }) => {
  const errors = await world(page);
  await openShoppe(page, "Stubborn", "Costs");
  const iron = page.locator("tr", { has: page.getByLabel("How you get Iron") }), ask = page.locator(".hp", { has: page.locator("h2", { hasText: "Prices from your bid tickets" }) }), counts = iron.locator("td").nth(2);
  await expect(counts).toHaveText("11");
  await expect(ask).toHaveCount(0);
  // Copied from the Building Records
  const taken = async (days: number, bid: number) => {
    const d = new Date(Date.now() - days * 86_400_000).toLocaleString("en-US", { month: "long", day: "numeric", year: "numeric" });
    await page.evaluate((t) => { const c = new DataTransfer(); c.setData("text/plain", t); document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: c, bubbles: true })); }, `${d}, 12:05 PM\t\tTestmate has taken a Ticket for 1000 units of Iron, at Admiral Island for ${bid} pieces of eight. (100% filled).\n${d}, 12:01 PM\t-50\tPaid for labor.`);
  };
  await taken(3, 8);
  await expect(ask).toContainText("Your last ticket: 1,000 at 8 on Admiral");
  await expect(ask).toContainText("That's 8.4 each with the fee. It counts at 11 now, what this shoppe buys it for.");
  await expect(counts).toHaveText("11"); // nothing changes by itself
  await button(page, "Use 8.4").click();
  await expect(counts).toHaveText("8.4");
  await expect(ask).toHaveCount(0);
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect(counts).toHaveText("11");
  await button(page, "Keep 11").click();
  await expect(ask).toHaveCount(0);
  await expect(counts).toHaveText("11");
  // You can still change your mind in the table. The next ticket asks again, with the average beside it
  await iron.getByRole("button", { name: "Use your last ticket, 8.4" }).click();
  await expect(counts).toHaveText("8.4");
  await taken(1, 10);
  await expect(ask).toContainText("It counts at 8.4 now, your own price.");
  for (const name of ["Use 10.5", "Average of your tickets, 9.5", "Dock price, 11", "Keep 8.4"]) await expect(ask.getByRole("button", { name })).toBeVisible();
  for (const width of [480, 1180]) {
    await page.setViewportSize({ width, height: 860 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `at ${width}`).toBeLessThanOrEqual(0);
    if (process.env.TICKET_SHOTS) await ask.screenshot({ path: `${process.env.TICKET_SHOTS}/ticket-${width}.png` });
  }
  await button(page, "Average of your tickets, 9.5").click();
  await expect(counts).toHaveText("9.5");
  await expect(iron).toContainText("Your bid tickets lately: 2,000");
  // The average has the next one in it, so there's nothing to ask
  await taken(0, 14);
  await expect(iron).toContainText("Your bid tickets lately: 3,000");
  await expect(ask).toHaveCount(0);
  await page.reload();
  await openShoppe(page, "Stubborn", "Costs");
  await expect(iron).toContainText("Your bid tickets lately: 3,000");
  expect(errors).toEqual([]);
});

test("your own price and how you get it are each shoppe's own", async ({ page }) => {
  const errors = await world(page);
  // Saved by an older Barnacle, where they counted at every shoppe: each starts with a copy
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); });
    const t = db.transaction(["shoppes", "usual"], "readwrite"), all = t.objectStore("shoppes").getAll();
    all.onsuccess = () => { for (const { own: _, ...s } of all.result) { t.objectStore("shoppes").put(s); if (s.id === "1") t.objectStore("shoppes").put({ ...s, id: "9", name: "The Second Forge" }); } };
    t.objectStore("usual").put({ item: "Iron", way: "bid", qty: null, price: 11 });
    await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = no; });
    db.close();
  });
  await page.reload();
  const iron = page.locator("tr", { has: page.getByLabel("How you get Iron") }), own = page.getByLabel("Your own price for Iron");
  const go = async (name: string) => { await page.click(".bz-nav [data-page=shoppes]"); await openShoppe(page, name, "Costs"); };
  await go("Second Forge");
  await expect(own).toHaveValue("11");
  await own.fill("4"); await own.press("Enter");
  await page.getByLabel("How you get Iron").selectOption("Traded");
  await expect(iron.locator("td").nth(2)).toHaveText("4");
  await go("Stubborn");
  await expect(own).toHaveValue("11");
  await expect(page.getByLabel("How you get Iron")).toHaveValue("bid");
  await own.fill(""); await own.press("Enter");
  await page.getByLabel("How you get Iron").selectOption("Barnacle works it out");
  await expect(iron).toContainText("What this shoppe buys it for");
  await page.reload();
  await go("Second Forge");
  await expect(own).toHaveValue("4");
  await expect(page.getByLabel("How you get Iron")).toHaveValue("trade");
  expect(errors).toEqual([]);
});

test("while it watches, the window is small and says what it has read", async ({ page }) => {
  test.slow();
  const errors = await world(page);
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await page.click("#watch");
  const side = page.locator("#beside");
  await expect(side).toContainText("Watching");
  await expect(page.locator("#page")).toBeHidden();
  await page.setViewportSize({ width: 340, height: 700 });
  const order = (buyer: string, item: string, qty: string) => ({ buyer, item, qty, last: "Worked on today", ready: "Ready", escrow: "400" });
  await drawGame(page, { shoppe: "The Stubborn Anvil", trade: "Iron Monger", owner: "Pengybr", managers: ["Marrowind"], tax: ["Weekly tax:", "7,250", "Due in 5 days."], rows: [order("Marrowind", "Large cannon balls", "40"), order("Tidewell", "Medium cannon balls", "60")], total: "800" });
  await expect(side.locator(".beside-shoppe")).toContainText("The Stubborn Anvil", { timeout: 40_000 });
  await expect(side.locator("li", { hasText: "Orders" })).toContainText("2 read");
  await expect(side.locator("li", { hasText: "Staff" })).toContainText("4 pirates");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/beside.png` });
  await side.getByRole("button", { name: "Full window" }).click();
  await expect(page.locator("#page")).toBeVisible();
  await expect(page.locator("#watch")).toHaveText("Stop watching"); // it goes on
  await page.click("#watch");
  expect(await page.evaluate(() => (window as any).__calls.some(([c]: [string]) => c === "watch_full"))).toBe(true);
  expect(errors).toEqual([]);
});
