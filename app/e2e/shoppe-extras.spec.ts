// Barnacle for Business, for 2.0.0-beta.4.5: copies that come in by themselves, an empty orders page, what's new, kinds of
// products, the Highlights tab, and watching from the main window. Every shoppe is made up.
import { expect, test, type Page } from "@playwright/test";
import { INVENTORY, PRICES, drawGame, type Drawn } from "./business-seed";
import { fakeNative, toMode } from "./fake-native";
import { seedGoals, seedShoppes } from "./shoppe-world";

const PANEL: Drawn = { shoppe: "Test Forge", trade: "Iron Monger", owner: "Testmate", managers: ["Pengybr"], tax: ["Weekly tax:", "7,250", "Due in 5 days."] };
const row = (item: string, qty: string) => ({ buyer: "Testbuyer", item, qty, last: "Worked on today", ready: "8 hours", escrow: "100" });
const copy = (page: Page, mark: number, text: string | null) => page.evaluate(([mark, text]) => { (window as any).__copy = { mark, text }; }, [mark, text] as const);
const slow = { timeout: 40_000 };

test("a small game window: the panel is narrow and a long name is on two lines", async ({ page }) => {
  test.setTimeout(100_000);
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await page.evaluate(() => {
    const held: string[] = (window as any).__held = [], box = document.querySelector("#beside")!;
    new MutationObserver(() => { if (box.classList.contains("reading")) held.push(box.querySelector(".beside-now")!.textContent!); }).observe(box, { childList: true, attributes: true });
  });
  await page.click("#watch");
  await page.setViewportSize({ width: 340, height: 860 });
  await drawGame(page, { ...PANEL, shoppe: "The Good Old Test Forge", narrow: 143, rows: [row("Iron", "10")], total: "100" });
  const side = page.locator("#beside");
  // While it reads, it stands out and asks you to stay there. That can be over in a moment, so what it said is kept
  await expect.poll(() => page.evaluate(() => (window as any).__held.join("\n")), slow).toContain("until I'm done");
  await expect(side).toContainText("The Good Old Test Forge", slow);
  await expect(side).not.toHaveClass(/reading/, slow);
  await side.getByRole("button", { name: "Add it" }).click();
  await expect(side).not.toContainText("can't see which shoppe");
  await expect(side.locator(".beside-steps > li").first()).toContainText("1 read, and they add up", slow);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/reading-done.png` });
});

test("two tailors with the same rent: what's copied goes to the one you're in", async ({ page }) => {
  test.setTimeout(100_000);
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await page.click("#watch");
  await page.setViewportSize({ width: 340, height: 860 });
  const side = page.locator("#beside"), rent = [25, 18, 11, 4].map((d) => `December ${d}, 2026, 8:10 AM\t-13,500\tWeekly tax collected.`).join("\n");
  for (const [i, shoppe] of ["Test Needle", "Grand Wardrobe"].entries()) {
    await drawGame(page, { ...PANEL, shoppe, trade: "Tailor", rows: [], total: "" });
    await expect(side).toContainText(shoppe, slow);
    // The second one could be the first with a new name, so it asks
    await side.getByRole("button", { name: i ? "No, add it as new" : "Add it" }).click(slow);
    await drawGame(page, { ...PANEL, shoppe, trade: "Tailor", records: ["December 25, 2026, 8:10 AM"] });
    await page.waitForTimeout(1500);
    await copy(page, i + 5, `${rent}\nDecember 3, 2026, 9:0${i} AM\t500\tSold 5 units of Red cloth to Buyerbee at Proper Carp.`);
    await expect(side.locator(".beside-steps > li", { hasText: "Building Records" })).toHaveClass(/done/, slow);
  }
  const kept = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business"); r.onsuccess = () => ok(r.result); });
    return new Promise<number[]>((ok) => { const r = db.transaction("ledger").objectStore("ledger").getAll(); r.onsuccess = () => ok(r.result.map((l: any) => l.lines.length)); });
  });
  expect(kept).toEqual([5, 5]);
});

test("over a hundred orders: scrolling down reads them all, without starting again", async ({ page }) => {
  test.setTimeout(150_000);
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await page.click("#watch");
  await page.setViewportSize({ width: 340, height: 860 });
  const rows = Array.from({ length: 122 }, (_, i) => ({ buyer: ["Testbuyer", "Pengybr", "Testmate"][i % 3], item: ["Iron", "Wood", "Hemp", "Rum spice"][i % 4], qty: String(100 + i), last: `Dec ${1 + (i % 28)}`, ready: "Ready", escrow: "10" }));
  const side = page.locator("#beside"), step = side.locator(".beside-steps > li").first();
  let had = 0;
  for (const first of [0, 23, 47, 66, 88]) {
    await drawGame(page, { ...PANEL, rows, first, total: "1,220" });
    if (!first) await side.getByRole("button", { name: "Add it" }).click(slow);
    const n = Math.min(122, first + 34);
    await expect(step).toContainText(n < 122 ? `${n} of` : "122 read, and they add up", slow);
    expect(n).toBeGreaterThan(had);
    had = n;
  }
});

test("wages are read when the island's picture is as big as their boxes", async ({ page }) => {
  test.setTimeout(100_000);
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await page.click("#watch");
  await page.setViewportSize({ width: 340, height: 860 });
  await drawGame(page, { ...PANEL, narrow: 199, island: true, wages: { pay: ["25", "30", "50"], charge: ["35", "45", "75"] } });
  const side = page.locator("#beside");
  await side.getByRole("button", { name: "Add it" }).click(slow);
  await expect(side.locator(".beside-steps > li").nth(1)).toHaveClass(/done/, slow);
  await expect(side.locator(".beside-steps > li").nth(1)).toContainText("25");
});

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
  await page.clock.setFixedTime(new Date("2026-12-15T12:00:00")); // December has a limited edition paint with a known recipe, January hasn't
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
  await toMode(page, "shoppes");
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
  await toMode(page, "pillage");
  await expect(tab("crew")).toBeVisible();
  await expect(tab("highlights")).toBeHidden();
});

test("every shoppe type has a price for each of its materials in Costs, also when others are still missing", async ({ page }) => {
  test.setTimeout(100_000);
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await page.evaluate(seedShoppes);
  // What the game sells on its markets, by who needs it
  const RAW: [string, string[]][] = [
    ["Distillery", ["Hemp", "Iron", "Sugar cane", "Wood"]],
    ["Apothecary", ["Elderberries", "Gold nuggets", "Iron", "Kraken's ink", "Madder", "Nettle", "Old man's beard", "Tellurium", "Weld"]],
    ["Weavery", ["Gold nuggets", "Hemp", "Old man's beard", "Tellurium"]],
    ["Iron monger", ["Chalcocite", "Cubanite", "Iron", "Leushite", "Lorandite", "Masuyite", "Papagoite", "Serandite", "Sincosite", "Tellurium", "Thorianite", "Wood"]],
    ["Shipyard", ["Iron", "Lacquer", "Sail cloth", "Stone", "Wood"]],
    ["Tailor", ["Gold nuggets", "Iron"]],
    ["Furnisher", ["Hemp", "Iron", "Stone", "Sugar cane", "Varnish", "Wood"]],
  ];
  await page.evaluate(async (all) => {
    const db = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const store = db.transaction("shoppes", "readwrite").objectStore("shoppes"), one = await new Promise<any>((ok) => { const r = store.getAll(); r.onsuccess = () => ok(r.result[0]); });
    // All of these have a price already, and nothing else does
    for (const [trade, items] of all) store.put({ ...one, id: `t-${trade}`, name: `Test ${trade}`, trade, orders: [], stock: items.map((item) => ({ item, have: 5, buy: 7, sell: null, use: 9, min: null, max: null })) });
    await new Promise((ok) => { store.transaction.oncomplete = ok; });
    db.close();
  }, RAW);
  await page.reload();
  for (const [trade, items] of RAW) {
    await page.click(".bz-nav [data-page=shoppes]");
    await page.locator(".shop", { hasText: `Test ${trade}` }).getByRole("button", { name: "Open" }).click();
    await page.click('[data-k="tab:costs"]');
    const card = page.locator("#material-prices");
    for (const item of items) await expect(card.getByLabel(`Your own price for ${item}`, { exact: true }), `${trade}: ${item}`).toBeVisible();
  }
  // Furnisher has the longest list: looking for one
  await page.getByLabel("Find a material").fill("hemp");
  await expect(page.locator("#material-prices tbody tr:not(.kind)")).toHaveCount(await page.locator("#material-prices tbody tr:not(.kind)", { hasText: /hemp/i }).count());
  if (process.env.SHOTS) {
    await page.click(".bz-nav [data-page=shoppes]");
    await page.locator(".shop", { hasText: "Test Distillery" }).getByRole("button", { name: "Open" }).click();
    await page.click('[data-k="tab:costs"]');
    await page.getByLabel("Find a material").fill("");
    await page.getByRole("button", { name: "Prices of materials" }).click();
    await page.screenshot({ path: `${process.env.SHOTS}/materials.png` });
  }
});

const kept = (page: Page) => page.evaluate(async () => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business"); r.onsuccess = () => ok(r.result); });
  return new Promise<{ id: string; name: string; was?: string[] }[]>((ok) => { const r = db.transaction("shoppes").objectStore("shoppes").getAll(); r.onsuccess = () => ok(r.result.map(({ id, name, was }: any) => ({ id, name, was }))); });
});
test("a shoppe with a new name in the game is renamed, keeps everything, and Undo takes it back", async ({ page }) => {
  test.setTimeout(120_000);
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.click("#watch");
  await drawGame(page, { ...PANEL });
  await expect(page.locator("#page")).toContainText("Is Test Forge yours?", slow);
  await page.locator("#page").getByRole("button", { name: "Add it", exact: true }).click();
  const [before] = await kept(page);
  await drawGame(page, { ...PANEL, shoppe: "Copper Kettle" });
  await expect(page.locator("#page")).toContainText("Was this Test Forge?", slow);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/ask.png` });
  await page.locator("#page").getByRole("button", { name: "Yes, rename it" }).click();
  await expect(page.locator("#undo")).toContainText("Copper Kettle: renamed from Test Forge");
  expect(await kept(page)).toEqual([{ id: before.id, name: "Copper Kettle", was: ["Test Forge"] }]);
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => kept(page)).toEqual([{ id: before.id, name: "Test Forge", was: [] }]);
  await drawGame(page, { ...PANEL, shoppe: "Somebody Else's", owner: "Stranger", managers: [] });
  await expect(page.locator("#watch-text")).toContainText("isn't on your list", slow);
  await drawGame(page, { ...PANEL, shoppe: "Copper Kettle" }); // walked in again
  await expect(page.locator("#page")).toContainText("Was this Test Forge?", slow);
  await page.locator("#page").getByRole("button", { name: "Yes, rename it" }).click();
  // Until the next reboot the game can still say the old name
  await drawGame(page, { ...PANEL, rows: [{ ...row("Iron", "10"), buyer: "Test Forge" }, { ...row("Iron", "20"), buyer: "Copper Kettle" }], total: "200" });
  await expect(page.locator("#watch-text")).toContainText("Read Copper Kettle", slow);
  expect(await kept(page)).toEqual([{ id: before.id, name: "Copper Kettle", was: ["Test Forge"] }]);
  await page.locator(".bz-tabs").getByRole("button", { name: "Orders" }).click();
  const line = page.locator("#page tbody tr");
  await expect(line).toHaveCount(1);
  await expect(line).toContainText("Copper Kettle");
  await expect(line).toContainText("30");
});

test("add my shoppes: a new name for one you have already", async ({ page }) => {
  await fakeNative(page, { pages: { "emerald:Pengybr": '<p><img src="/i/shop-weavery.png" title="Silver Spindle on Admiral Island" alt="Silver Spindle on Admiral Island"></p>' }, settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(seedShoppes);
  await page.reload();
  await expect(page.locator(".shop")).toHaveCount(3);
  await page.locator("#page").getByRole("button", { name: "Add my shoppes" }).click();
  const which = page.getByLabel("What Silver Spindle is");
  await expect(which.locator("option:checked")).toHaveText("The Loose Thread, renamed");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/mine.png` });
  await page.locator("#page").getByRole("button", { name: "Add them" }).click();
  await expect(page.locator("#undo")).toContainText("1 shoppe renamed.");
  await expect(page.locator(".shop")).toHaveCount(3);
  await expect(page.locator(".shop", { hasText: "Silver Spindle" })).toHaveCount(1);
  expect((await kept(page)).find((s) => s.id === "3")).toEqual({ id: "3", name: "Silver Spindle", was: ["The Loose Thread"] });
  // By hand: the old name can be taken out again
  await page.locator(".shop", { hasText: "Silver Spindle" }).getByRole("button", { name: "Open" }).click();
  await page.locator("#page").getByRole("button", { name: "Settings" }).click();
  await page.locator("#page").getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Old names")).toHaveValue("The Loose Thread");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/edit.png` });
  await page.getByLabel("Old names").fill("");
  await page.locator("#page").getByRole("button", { name: "Save" }).click();
  await expect.poll(async () => (await kept(page)).find((s) => s.id === "3")!.was).toEqual([]);
});

test("a new name while you have two shoppes of that type: you pick the one it was", async ({ page }) => {
  test.setTimeout(100_000);
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(seedShoppes);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business"); r.onsuccess = () => ok(r.result); }), t = db.transaction("shoppes", "readwrite").objectStore("shoppes");
    const s = await new Promise<any>((ok) => { const r = t.get("1"); r.onsuccess = () => ok(r.result); });
    await new Promise((ok) => { t.put({ ...s, rentDue: null }); t.put({ ...s, id: "4", name: "Second Anvil", rentDue: null }).onsuccess = ok; });
  });
  await page.reload();
  await page.click("#watch");
  await drawGame(page, { ...PANEL, shoppe: "Copper Kettle", owner: "Pengybr", managers: [] });
  const main = page.locator("#page"), which = main.getByLabel("Its name before");
  await expect(which).toBeVisible(slow);
  await which.selectOption("Second Anvil");
  await page.locator(".bz-nav").getByRole("button", { name: "Staff" }).click(); // drawn again: it's still picked
  await expect(which.locator("option:checked")).toHaveText("Second Anvil");
  await main.getByRole("button", { name: "Rename it" }).click();
  await expect.poll(async () => (await kept(page)).find((s) => s.id === "4")).toEqual({ id: "4", name: "Copper Kettle", was: ["Second Anvil"] });
  expect(await kept(page)).toHaveLength(4);
});
