// Barnacle for Business, 2.0.0-beta.4: setting up a shoppe from the small window beside the game, and telling staff apart whose
// names are nearly alike.
import { expect, test, type Page } from "@playwright/test";
import { INVENTORY, PRICES, drawGame, type Drawn } from "./business-seed";
import { fakeNative } from "./fake-native";

const PANEL: Drawn = { shoppe: "Test Forge", trade: "Iron Monger", owner: "Testmate", managers: ["Pengybr"], tax: ["Weekly tax:", "7,250", "Due in 5 days."] };
const paste = (page: Page, text: string) => page.evaluate((t) => { const d = new DataTransfer(); d.setData("text/plain", t); document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true })); }, text);
const staffPage = (names: string[], open: string, wages: [string, string, string], can: [boolean, boolean, boolean] = [true, false, false]): Drawn => ({ ...PANEL, staff: { names, open, wages, can, throughput: 15 } });

test("a new shoppe is set up beside the game: walked into, read, pasted, all in one place", async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await page.click("#watch");
  await page.setViewportSize({ width: 340, height: 860 });
  const side = page.locator("#beside"), step = (name: string) => side.locator(".beside-steps > li", { has: page.locator(`b:text-matches("^${name}")`) }), slow = { timeout: 40_000 };
  // Pasting before Barnacle knows the shoppe puts it nowhere
  await drawGame(page, PANEL);
  await expect(side).toContainText("Is Test Forge yours?", slow);
  await side.getByRole("button", { name: "Add it" }).click();
  await expect(side.locator("h2", { hasText: "Test Forge" })).toBeVisible();
  await expect(side.locator(".beside-steps > li")).toHaveCount(6);
  await expect(step("Orders")).toContainText("Open Manage Orders");

  // Names that are nearly alike, like a player's alts: each one is somebody else
  const names = ["Pengyb", "Pengybr", "Pengybra", "Pengybrr"];
  await drawGame(page, staffPage(names, "Pengyb", ["25", "30", "50"]));
  await expect(step("Staff")).toContainText("4 read, and what 1 of them earns", slow);
  await expect(step("Staff")).toHaveClass(/done/); // nobody else has to be clicked
  await expect(side.locator(".beside-staff")).toHaveCount(0);
  await step("Staff").getByRole("button", { name: "Names and pay" }).click();
  await expect(side.locator(".beside-staff li")).toHaveText(["Pengybbasic, 25 an hour", "Pengybrthe shoppe's pay", "Pengybrathe shoppe's pay", "Pengybrrthe shoppe's pay"]);
  await expect(side).not.toContainText("Scroll");
  await drawGame(page, staffPage(names, "Pengybrr", ["26", "31", "51"], [true, true, false]));
  await expect(step("Staff")).toContainText("what 2 of them earn", slow);
  await expect(side.locator(".beside-staff li").last()).toHaveText("Pengybrrskilled, 31 an hour");

  // What the game copies goes to the shoppe you're in
  await expect(step("Prices")).toContainText("double-click its tab");
  await paste(page, PRICES);
  await expect(step("Prices")).toContainText("3 things");
  await expect(page.locator("#undo")).toContainText("Test Forge: Prices and stock for 3 things");
  await paste(page, INVENTORY);
  await expect(step("Inventory")).toContainText("120,500 PoE in the coffers");
  await expect(step("Prices")).toHaveClass(/done/);
  await paste(page, "December 20, 2026, 12:54 AM\n4,140\nSold 30 units of Iron to Testbuyer at Test Port.");
  await expect(step("Building Records")).toContainText("In the ledger");
  await paste(page, "something else");
  await expect(page.locator("#undo")).toContainText("What you copied starts with");
  await drawGame(page, { ...PANEL, wages: { pay: ["25", "30", "50"], charge: ["30", "40", "55"] } });
  await expect(step("Wages")).toContainText("25 / 30 / 50", slow);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  // What was said never covers a button, in a low window either
  await paste(page, INVENTORY);
  await expect(page.locator("#undo")).toBeVisible();
  for (const height of [860, 420]) {
    await page.setViewportSize({ width: 340, height });
    const [said, stop] = [await page.locator("#undo").boundingBox(), await side.getByRole("button", { name: "Stop watching" }).boundingBox()];
    expect(stop!.y + stop!.height).toBeLessThanOrEqual(said!.y);
    expect(said!.y + said!.height).toBeLessThanOrEqual(height);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/said-${height}.png` });
  }
  await page.setViewportSize({ width: 340, height: 860 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/setup-beside.png`, fullPage: true });

  // Back in the whole window: what's left is on the shoppe's page, and everybody has their own pay
  await side.getByRole("button", { name: "Full window" }).click();
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.click("#watch");
  await page.locator(".bz-nav [data-page=shoppes]").click();
  await expect(page.locator(".shop")).toContainText("Not set up yet: 4 of 5");
  await page.locator(".shop").getByRole("button", { name: "Open" }).click();
  const todo = page.locator(".hp", { hasText: "Set up this shoppe" });
  await expect(todo).toContainText("4 of 5 done");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/setup-page.png` });
  const staff = await page.evaluate(() => new Promise<string[]>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onsuccess = () => { const q = r.result.transaction("staff").objectStore("staff").getAll(); q.onsuccess = () => ok(q.result.map((h: any) => `${h.pirate} ${h.jobs[0].pay?.skilled ?? "-"}`).sort()); }; }));
  expect(staff).toEqual(["Pengyb -", "Pengybr -", "Pengybra -", "Pengybrr 31"]);
  await todo.getByRole("button", { name: "Set it up with the game open" }).click();
  await expect(side.locator(".beside-steps")).toBeVisible();
  await side.getByRole("button", { name: "Stop watching" }).click();
  await todo.getByRole("button", { name: "Hide this" }).click();
  await expect(todo).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("another shoppe: the one before goes away at once, and a click on a pirate is read quickly", async ({ page }) => {
  test.setTimeout(150_000);
  await fakeNative(page, { settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  await page.evaluate(() => { (window as any).__beside = "docked"; });
  await page.click("#watch");
  await page.setViewportSize({ width: 340, height: 860 });
  const side = page.locator("#beside"), slow = { timeout: 40_000 }, NEXT: Drawn = { ...PANEL, shoppe: "Test Anchor", trade: "Shipyard" };
  for (const at of [PANEL, NEXT]) {
    await drawGame(page, at);
    await expect(side).toContainText(`Is ${at.shoppe} yours?`, slow);
    await side.getByRole("button", { name: "Add it" }).click();
    await expect(side.locator("h2", { hasText: at.shoppe })).toBeVisible();
  }
  // Watching again: nothing about the last shoppe until it's known where you are
  await side.getByRole("button", { name: "Stop watching" }).click();
  await page.evaluate(() => { (window as any).__picture = new ArrayBuffer(0); });
  await page.click("#watch");
  await expect(side).toBeVisible();
  await expect(side.locator(".beside-steps")).toHaveCount(0);
  // Names that read the same with any computer's letters: with one letter apart, the reader rightly asks for a click on some
  const names = ["Amberton", "Brackwater", "Candlemas", "Dunmore", "Elderman", "Farhaven", "Greenwater", "Hammerton", "Kettleman", "Lanternest", "Marrowind", "Northman", "Oakhaven", "Pepperton", "Ravensea", "Saltwater", "Tamarand", "Underwood", "Vandermeer", "Westerman", "Yarrowden", "Bannerman", "Cobblestone"];
  await page.evaluate(() => { const seen = ((window as any).__heads = new Set<string>()); new MutationObserver(() => { for (const h of document.querySelectorAll("#beside h2")) seen.add(h.firstChild!.textContent!); }).observe(document.getElementById("beside")!, { childList: true, subtree: true }); });
  // Straight to one of its pages
  const page2 = (open: string) => drawGame(page, { ...PANEL, staff: { names, open, wages: ["25", "30", "50"], can: [true, true, false], throughput: 15 } });
  await page2(names[0]);
  await expect(side).toContainText("23 read", slow);
  expect(await page.evaluate(() => [...(window as any).__heads])).toEqual(["Test Forge"]);
  const took: number[] = [];
  for (const [i, n] of [names[5], names[6], names[22]].entries()) {
    const from = Date.now();
    await page2(n);
    await expect(side).toContainText(`what ${i + 2} of them earn`, slow);
    took.push(Date.now() - from);
  }
  console.log(`a click on a pirate: ${took.join(", ")} ms`);
});
