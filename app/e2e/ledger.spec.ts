// Barnacle for Business: the ledger. Building Records are pasted, and it says what came in, went out and was earned. All made up.
import { expect, test, type Page } from "@playwright/test";
import { fakeNative } from "./fake-native";
import { PRICES } from "./business-seed";
import { copied, ownOrder, type Record } from "./ledger-seed";
import { seedShoppes } from "./shoppe-world";

const button = (page: Page, name: string | RegExp) => page.locator("#page").getByRole("button", { name, exact: typeof name === "string" });
const paste = (page: Page, text: string) => page.evaluate((t) => { const d = new DataTransfer(); d.setData("text/plain", t); document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true })); }, text);
const tile = (page: Page, n: number) => page.locator(".hk.ledger > div").nth(n).locator("b");
const card = (page: Page, title: string) => page.locator(".hp", { has: page.locator("h2", { hasText: title }) });
async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  return errors;
}
async function add(page: Page, name: string, type: string, wages = true) {
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await button(page, /^Add (a )?shoppe$/).click();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Type", { exact: true }).last().selectOption(type);
  if (wages) for (const [l, v] of [["basic labor", "10"], ["skilled labor", "20"], ["expert labor", "30"]]) await page.getByLabel(l).first().fill(v);
  await button(page, "Save").click();
  await expect(page.locator(".bz-title h1")).toContainText(name);
}
// The hours just gone, so they're in this week, or the last one at most
const NOW = Math.floor(Date.now() / 60_000) * 60_000, ago = (h: number) => NOW - h * 3_600_000;
const LIST: Record[] = [
  [ago(1), -5000, "Weekly tax collected."],
  [ago(2), 6000, "Sold 100 units of Large cannon balls to Buyerbee at Proper Carp."],
  ...ownOrder(ago(3), "Pengybr", "Test Forge", 200, "Large cannon balls", 7000, 5600, 400),
  [ago(4), -20_000, "Pengybr withdrew 20,000 pieces of eight."],
  [ago(5), -1200, "Bought 120 units of Iron from Sellersue at Closed Bullhead."],
];

test("records are pasted into a shoppe: in, out, profit, and never twice", async ({ page }) => {
  const errors = await start(page);
  await add(page, "Test Forge", "Iron monger");
  await button(page, "Ledger").click();
  await expect(page.locator("#page")).toContainText("Paste your Building Records");
  await paste(page, copied(LIST));
  await expect(page.locator("#undo")).toContainText("8 new records");
  await expect(page.locator(".hp.gap")).toHaveCount(0);
  // In: the sale. Out: rent, iron, and the 1,000 that didn't come back from the shoppe's own order
  await expect(tile(page, 1)).toHaveText("6,000");
  await expect(tile(page, 2)).toHaveText("7,200");
  await expect(tile(page, 3)).toHaveText("−21,200");
  // What the balls cost isn't known without prices, so they aren't in the profit yet
  await expect(tile(page, 0)).toHaveText("−5,000");
  await expect(card(page, "What earned the most")).toContainText("leaves out Large cannon balls");
  await paste(page, PRICES);
  await expect(page.locator("#undo")).toContainText("Prices and stock");
  await expect(tile(page, 0)).toHaveText("−1,600"); // 100 × (60 − 26) − 5,000
  await expect(card(page, "What earned the most")).toContainText("made");
  await expect(card(page, "What earned the most").locator("tr.total")).toContainText("−1,600");
  // The withdrawal was guessed right, and is remembered once it's said
  await expect(card(page, "What are these?")).toContainText("Pengybr withdrew");
  await expect(card(page, "What are these?").locator("select")).toHaveValue("moved");
  await card(page, "What are these?").locator("select").selectOption("spent");
  await button(page, "That's it").click();
  await expect(card(page, "What are these?")).toHaveCount(0);
  await expect(tile(page, 2)).toHaveText("27,200");
  // Again: nothing changes. And a restart keeps it
  await paste(page, copied(LIST.slice(0, 5)));
  await expect(page.locator("#undo")).toContainText("already had all");
  await page.reload();
  await page.locator(".bz-nav [data-page=ledger]").click();
  await expect(tile(page, 1)).toHaveText("6,000");
  expect(errors).toEqual([]);
});

test("the rent in the records sets the next rent day, undo takes a paste back, and records can be deleted", async ({ page }) => {
  await start(page);
  await add(page, "Test Forge", "Iron monger");
  await button(page, "Ledger").click();
  await paste(page, copied(LIST));
  await expect(page.locator("#undo")).toContainText("8 new records");
  await button(page, "Overview").click();
  await expect(page.locator("#page")).toContainText("5,000 rent comes out of them");
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#page")).not.toContainText("rent comes out of them");
  await button(page, "Ledger").click();
  await expect(page.locator("#page")).toContainText("Paste your Building Records");
  await paste(page, copied(LIST));
  await button(page, "Delete these records").click();
  await expect(page.locator("#page")).toContainText("Paste your Building Records");
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect(tile(page, 1)).toHaveText("6,000");
  // Deleting the shoppe takes them along, and undo brings both back
  await button(page, "Settings").click();
  await button(page, "Edit").click();
  await button(page, "Delete this shoppe").click();
  const records = () => page.evaluate(() => new Promise<number>((ok) => { const r = indexedDB.open("barnacle-business"); r.onsuccess = () => { const c = r.result.transaction("ledger").objectStore("ledger").count(); c.onsuccess = () => { r.result.close(); ok(c.result); }; }; }));
  await expect.poll(records).toBe(0);
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect.poll(records).toBe(1);
});

test("with more shoppes it asks where the records go, or sees it by itself", async ({ page }) => {
  await start(page);
  await add(page, "Test Forge", "Iron monger");
  await add(page, "Test Loom", "Weavery");
  await page.locator(".bz-nav [data-page=ledger]").click();
  const loose: Record[] = [[ago(20), 500, "Sold 10 units of Red cloth to Buyerbee at Proper Carp."], [ago(21), 300, "Sold 6 units of Red cloth to Buyerbee at Proper Carp."], [ago(22), 250, "Sold 5 units of Red cloth to Buyerbee at Proper Carp."]];
  await paste(page, copied(loose));
  await expect(page.locator("#page")).toContainText("Which shoppe are these from?");
  await page.getByLabel("Shoppe", { exact: true }).selectOption({ label: "Test Loom" });
  await button(page, "Add them").click();
  await expect(page.locator("#undo")).toContainText("Test Loom: 3 new records");
  // The forge is named in its own order, though the loom is open
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await page.locator(".shop", { hasText: "Test Loom" }).getByRole("button", { name: "Open" }).click();
  await paste(page, copied(LIST));
  await expect(page.locator("#undo")).toContainText("They're from Test Forge, so they went there");
  // Lines the loom already has, pasted with the forge open
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await page.locator(".shop", { hasText: "Test Forge" }).getByRole("button", { name: "Open" }).click();
  await paste(page, copied([[ago(19), 50, "Sold 1 units of Red cloth to Buyerbee at Proper Carp."], ...loose]));
  await expect(page.locator("#undo")).toContainText("Test Loom: 1 new record, and 3 you already had. They're from Test Loom");
  await page.locator(".bz-nav [data-page=ledger]").click();
  await expect(card(page, "By shoppe").locator("tbody tr")).toHaveCount(2);
  await expect(tile(page, 1)).toHaveText("7,100");
  await page.getByLabel("Shoppe", { exact: true }).selectOption({ label: "Test Loom" });
  await expect(tile(page, 1)).toHaveText("1,100");
});

test("two tailors: records that don't fit the open one are asked about, and mixed ones are taken apart", async ({ page }) => {
  await start(page);
  await add(page, "Test Needle", "Tailor");
  await add(page, "Test Thread", "Tailor");
  const rent: Record[] = [2, 9, 16, 23].map((d) => [ago(d * 24), -7250, "Weekly tax collected."]);
  const sales = (item: string, hour: number): Record[] => [3, 10, 17, 20].map((d) => [ago(d * 24 + hour), 500, `Sold 5 units of ${item} to Buyerbee at Proper Carp.`]);
  const newest = (list: Record[]) => copied([...list].sort((a, b) => b[0] - a[0])), needle = newest([...rent, ...sales("Red shirt", 1)]), thread = newest([...rent, ...sales("Blue shirt", 2)]);
  const go = async (name: string) => { await page.locator(".bz-nav [data-page=shoppes]").click(); await page.locator(".shop", { hasText: name }).getByRole("button", { name: "Open" }).click(); };
  await go("Test Needle");
  await paste(page, needle);
  await expect(page.locator("#undo")).toContainText("Test Needle: 8 new records");
  // The other one's, with the first one open: the rent is the same, but the sales aren't
  await paste(page, thread);
  await expect(page.locator("#page")).toContainText("They don't look like Test Needle's");
  await page.getByLabel("Shoppe", { exact: true }).selectOption({ label: "Test Thread" });
  await button(page, "Add them").click();
  await expect(page.locator("#undo")).toContainText("Test Thread: 8 new records");
  // Mixed before: the first one has the other's sales too
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business"); r.onsuccess = () => ok(r.result); });
    const t = db.transaction("ledger", "readwrite"), s = t.objectStore("ledger"), all = await new Promise<any[]>((ok) => { const r = s.getAll(); r.onsuccess = () => ok(r.result); });
    const a = all.find((l) => l.lines.some((x: any) => /Red/.test(x.text))), b = all.find((l) => l !== a);
    a.lines = [...a.lines, ...b.lines.filter((x: any) => /Blue/.test(x.text))].sort((x: any, y: any) => x.at - y.at);
    s.put(a);
    await new Promise((ok) => { t.oncomplete = ok; });
    db.close();
  });
  await page.reload();
  await go("Test Needle");
  await button(page, "Ledger").click();
  await expect(card(page, "Also in Test Thread")).toContainText("4 of these records");
  await button(page, "Test Thread's: take them out here").click();
  await expect(page.locator("#undo")).toContainText("4 records taken out of Test Needle");
  await expect(card(page, "Also in Test Thread")).toHaveCount(0);
  await expect(card(page, "Every record")).not.toContainText("Blue shirt");
  await expect(card(page, "Every record")).toContainText("Weekly tax");
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect(card(page, "Also in Test Thread")).toBeVisible();
});

test("days with nothing between two pastes are pointed out", async ({ page }) => {
  await start(page);
  await add(page, "Test Forge", "Iron monger");
  await button(page, "Ledger").click();
  await page.getByText("Paste your Building Records").waitFor();
  await paste(page, copied([[ago(200), 40, "Sold 1 units of Red cloth to Buyerbee at Proper Carp."], [ago(201), 0, "Pengybr placed an order for 1 units of Grog."]]));
  await expect(page.locator("#undo")).toContainText("2 new records");
  await paste(page, copied(LIST));
  await expect(page.locator(".hp.gap")).toContainText("nothing between");
  await button(page, "Nothing happened then").click();
  await expect(page.locator(".hp.gap")).toHaveCount(0);
});

test("narrow: nothing sticks out, and every heading has its ?", async ({ page }) => {
  await start(page);
  await page.evaluate(seedShoppes);
  await page.reload();
  await page.locator(".bz-nav [data-page=ledger]").click();
  await expect(page.locator(".weeks svg")).toBeVisible();
  for (const width of [1180, 700, 420]) {
    await page.setViewportSize({ width, height: 860 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), String(width)).toBeLessThanOrEqual(0);
  }
  for (const h of await page.locator("#page h1, #page h2").all()) await expect(h.locator(".qhelp"), await h.textContent() ?? "").toHaveCount(1);
});
