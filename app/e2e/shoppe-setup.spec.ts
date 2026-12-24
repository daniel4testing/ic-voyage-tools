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
  await expect(step("Staff")).toContainText("4 read. Click each one in the game to add what they earn: 1 of 4", slow);
  await expect(step("Staff").locator(".beside-staff li")).toHaveText(["Pengybbasic, 25 an hour", "PengybrNot clicked yet", "PengybraNot clicked yet", "PengybrrNot clicked yet"]);
  await expect(side).not.toContainText("Scroll");
  await drawGame(page, staffPage(names, "Pengybrr", ["26", "31", "51"], [true, true, false]));
  await expect(step("Staff")).toContainText("2 of 4", slow);
  await expect(step("Staff").locator(".beside-staff li").last()).toHaveText("Pengybrrskilled, 31 an hour");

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
