// The Supply run in Barnacle for Business: what to get, one thing by itself, the trip, and the list for the phone. All made up.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { fakeNative } from "./fake-native";
import { seedShoppes, seedSupply } from "./shoppe-world";
import { SUPPLY_MARKET } from "./supply-seed";

const card = (page: Page, title: string) => page.locator(".hp", { has: page.locator("h2", { hasText: title }) });
const row = (page: Page, item: string) => page.locator(".plan tr.click", { has: page.getByRole("button", { name: item, exact: true }) });
const need = (page: Page, shoppe: string, item: string) => card(page, shoppe).locator(".need tbody tr", { has: page.locator("b", { hasText: new RegExp(`^${item}$`) }) });
async function start(page: Page, seed = true, step = "get") {
  await fakeNative(page, { market: { emerald: SUPPLY_MARKET }, settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  if (seed) { await page.evaluate(seedShoppes); await page.evaluate(seedSupply); await page.evaluate(() => localStorage.setItem("ivt_supply", JSON.stringify({ emerald: { ...JSON.parse(localStorage.getItem("ivt_supply") ?? "{}").emerald, home: "Scrimshaw Island" } }))); }
  await page.reload();
  await page.click('[data-page="supply"]');
  if (seed && step !== "need") await page.click(`[data-k="supply:${step}"]`);
}
const again = async (page: Page, step: string) => { await page.reload(); await page.click('[data-page="supply"]'); await page.click(`[data-k="supply:${step}"]`); };

test("says what to do for each thing, within the limit, and every heading has a ?", async ({ page }) => {
  await start(page);
  await expect(row(page, "Nettle")).toContainText(/Get 200Check the bid.*Bowditch, 5 leagues.*Worth it up to 114\. The dock asks 122/);
  await expect(row(page, "Tellurium")).toContainText(/Get 200Buy.*Admiral, 6 leagues.*Pay up to 30/);
  await expect(row(page, "Hemp")).toContainText("Buy at home");
  await expect(row(page, "Iron")).toContainText(/Check the bid.*Scrimshaw/);
  await expect(row(page, "Yellow dye")).toContainText(/Buy ready made.*Making it costs/);
  await expect(row(page, "Red dye")).toContainText(/Make it.*At Vat's Up.*Ready made costs 1,400/);
  await expect(row(page, "Madder")).toContainText(/Get 400, for red dyeBuy/);
  await expect(row(page, "Lobelia")).toContainText(/Buy|Bid|merchants/);
  // With the bar down nobody sails, and up it goes far for less
  const far = page.getByLabel("The most leagues to sail home");
  await far.fill("0");
  await expect(row(page, "Tellurium")).not.toContainText("Admiral");
  await far.fill("12");
  await page.getByLabel("Cost per league in PoE").fill("40");
  await page.getByLabel("Cost per league in PoE").press("Tab");
  await again(page, "get");
  await expect(page.getByLabel("Cost per league in PoE")).toHaveValue("40"); // kept
  for (const h of await page.locator("#page h1, #page h2").all()) await expect(h.locator(".qhelp")).toHaveCount(1);
});

test("the high bid you type in the list decides that line for sure", async ({ page }) => {
  await start(page);
  const bid = page.getByLabel("High bid you saw for nettle on Bowditch"), iron = page.getByLabel("High bid you saw for iron on Scrimshaw");
  await bid.fill("105"); await bid.press("Tab");
  await expect(row(page, "Nettle").locator(".way")).toHaveText("Bid");
  await expect(row(page, "Nettle")).toContainText("Saves 2,065 over the dock, sailing included");
  await expect(row(page, "Tellurium").getByRole("button")).toBeFocused(); // the place on the page is kept
  await iron.fill("20"); await iron.press("Enter");
  await expect(row(page, "Iron").locator(".way")).toHaveText("Buy at home");
  await bid.fill("130"); await bid.press("Enter");
  await expect(row(page, "Nettle").locator(".way")).toHaveText("Buy");
  await expect(row(page, "Nettle")).toContainText("Cheaper than bidding 130 on Bowditch");
  // A click right after typing still counts
  await bid.fill("106");
  await row(page, "Tellurium").getByRole("button").click();
  await expect(page.getByRole("radiogroup", { name: "Every way to get tellurium" })).toBeVisible();
  await again(page, "get");
  await expect(bid).toHaveValue("106");
});

test("one line opens: every way to get it, the high bid, needing it now and choosing another way", async ({ page }) => {
  await start(page);
  await row(page, "Nettle").click();
  const ways = page.getByRole("radiogroup", { name: "Every way to get nettle" }), way = (name: string) => ways.locator(".sr-way", { hasText: name }), bid = ways.getByLabel("High bid you saw for nettle on Bowditch");
  await expect(way("Buy on Armstrong")).toContainText("Past your limit");
  await expect(ways.getByRole("radio", { name: "Buy on Armstrong" })).toBeDisabled();
  await bid.fill("105"); await bid.press("Tab");
  await expect(way("Bid on Bowditch")).toContainText(/200 at 105 \+ fee 1,060 \+ sailing 275.*22,335/);
  await expect(ways.getByRole("radio", { name: "Bid on Bowditch" })).toBeChecked();
  await bid.fill("130"); await bid.press("Tab");
  await expect(ways.getByRole("radio", { name: "Buy on Admiral" })).toBeChecked();
  await bid.fill(""); await bid.press("Tab");
  await expect(way("Bid on Bowditch")).toContainText("Worth it up to 114");
  await ways.getByLabel("When do you need it?").selectOption("now");
  await expect(ways.getByRole("radio", { name: "Buy on Admiral" })).toBeChecked();
  await ways.getByRole("radio", { name: "Buy on Scrimshaw" }).click();
  await expect(row(page, "Nettle").locator(".way")).toHaveText("Buy at home");
  await page.getByRole("button", { name: "Let Barnacle choose" }).click();
  await expect(row(page, "Nettle").locator(".way")).toHaveText("Buy");
  await row(page, "Nettle").click();
  await expect(ways).toHaveCount(0);
  await row(page, "Yellow dye").click();
  await page.getByRole("radio", { name: "Make it at Vat's Up" }).click();
  await expect(row(page, "Yellow dye").locator(".way")).toHaveText("Make it");
  await expect(row(page, "Weld")).toContainText("Get 400, for yellow dye");
});

test("what you need: have, want and so get, for each shoppe, and your own number stays", async ({ page }) => {
  await start(page, true, "need");
  await expect(need(page, "Vat's Up", "Nettle")).toContainText(/40.*200/);
  const box = page.getByLabel("How many nettle you want at Vat's Up");
  await expect(box).toHaveValue("240");
  await box.fill("100"); await box.press("Tab");
  await expect(need(page, "Vat's Up", "Nettle").locator(".get")).toHaveText("60");
  await again(page, "need");
  await expect(box).toHaveValue("100");
  await page.getByRole("button", { name: "Back to 240" }).click();
  await expect(need(page, "Vat's Up", "Nettle").locator(".get")).toHaveText("200");
  await page.getByRole("button", { name: "Leave nettle out" }).click();
  await expect(card(page, "Vat's Up")).toContainText("Left out: nettle");
  await page.getByRole("button", { name: "Put back" }).click();
  await expect(need(page, "Vat's Up", "Nettle")).toBeVisible();
  await page.getByRole("button", { name: "Top up 90" }).click();
  await expect(need(page, "Vat's Up", "Elderberries").locator(".get")).toHaveText("90");
  for (const h of await page.locator("#page h1, #page h2").all()) await expect(h.locator(".qhelp")).toHaveCount(1);
  await page.getByRole("button", { name: "See where to get it" }).click();
  await expect(row(page, "Elderberries")).toContainText("Get 90");
});

test("what you want to make puts what goes in on the list, next to the supplies you add", async ({ page }) => {
  await start(page, true, "need");
  const shop = card(page, "Sew What");
  await shop.getByRole("button", { name: "I want to make…" }).click();
  await shop.getByLabel("What to make").fill("Red dye");
  await shop.getByLabel("How many to make").fill("200");
  await shop.getByRole("button", { name: "Add it" }).click();
  await expect(shop).toContainText("Sew What can't make red dye: that's for an apothecary.");
  await shop.getByLabel("What to make").fill("Blue cloth"); await shop.getByLabel("What to make").press("Tab");
  await shop.getByRole("button", { name: "Add it" }).click();
  await expect(shop.locator(".need-make")).toContainText(/Blue cloth20 orders of 10.*20 blue dyeGet 20.*200 hempIn the hold/);
  await expect(need(page, "Sew What", "Blue dye")).toContainText("20 for blue cloth");
  // Made in the other shoppe: then there's nothing to get for it
  const vats = card(page, "Vat's Up");
  await vats.getByRole("button", { name: "I want to make…" }).click();
  await vats.getByLabel("What to make").fill("Blue dye"); await vats.getByLabel("What to make").press("Tab");
  await vats.getByLabel("How many to make").fill("50");
  await vats.getByRole("button", { name: "Add it" }).click();
  await expect(need(page, "Sew What", "Blue dye")).toContainText("You make it");
  await vats.getByRole("button", { name: "Add a supply" }).click();
  await vats.getByLabel("What to get").fill("nothing real");
  await vats.getByLabel("How many you want there").fill("40");
  await vats.getByRole("button", { name: "Add it" }).click();
  await expect(vats).toContainText('I don\'t know "nothing real"');
  await vats.getByLabel("What to get").fill("weld"); await vats.getByLabel("What to get").press("Tab");
  await vats.getByRole("button", { name: "Add it" }).click();
  await expect(need(page, "Vat's Up", "Weld").locator(".get")).toHaveText("40");
  await page.getByRole("button", { name: "Don't make blue cloth" }).click();
  await expect(need(page, "Sew What", "Blue dye")).toHaveCount(0);
});

test("a thing that comes in colors asks for them first, and then knows what goes in", async ({ page }) => {
  await start(page, true, "need");
  await page.getByLabel("Shoppes on").selectOption("Admiral Island");
  const shop = card(page, "The Stubborn Anvil");
  await shop.getByRole("button", { name: "I want to make…" }).click();
  await shop.getByLabel("What to make").fill("cutlass"); await shop.getByLabel("What to make").press("Tab");
  await shop.getByLabel("How many to make").fill("10");
  await shop.getByRole("button", { name: "Add it" }).click();
  await expect(shop.getByRole("alert")).toContainText(/Pick the colors?: what goes in depends on/);
  const colors = shop.locator(".bz-form select");
  await colors.nth(0).selectOption("red");
  if (await colors.count() > 1) await colors.nth(1).selectOption("black");
  await shop.getByRole("button", { name: "Add it" }).click();
  await expect(shop.locator(".need-make")).toContainText(/Cutlass \(red.*red enamel/);
  await again(page, "need");
  await expect(shop.locator(".need-make")).toContainText("red enamel"); // kept
});

test("amounts from before go to the shoppe that needs them", async ({ page }) => {
  await start(page, true, "need");
  await page.evaluate(() => localStorage.setItem("ivt_supply", JSON.stringify({ emerald: { home: "Scrimshaw Island", homes: { "Scrimshaw Island": { qty: { Iron: 300, Weld: 40, Hemp: 0 }, choice: {}, now: [] } } } })));
  await again(page, "need");
  await expect(need(page, "Vat's Up", "Iron").locator(".get")).toHaveText("300");
  await expect(need(page, "Vat's Up", "Weld").locator(".get")).toHaveText("40");
  await expect(card(page, "Sew What")).toContainText("Left out: hemp");
});

test("the trip counts the way home, and the phone's page shows the same list with nothing sent", async ({ page }) => {
  await start(page);
  await page.click('[data-k="supply:trip"]');
  await expect(card(page, "The route")).toContainText("11 leagues home, tickets included");
  await expect(card(page, "Does it fit?")).toContainText(/Sloop: \d+% full/);
  const stops = card(page, "Stops").locator(".stop");
  await expect(stops.nth(0)).toContainText(/Scrimshaw.*Place bids for.*500 iron.*Buy 1,000 hemp.*Send the empty sloop to Admiral with swabbies/);
  await expect(stops.nth(1)).toContainText(/Bowditch, by free ferry.*200 nettle \(up to 11\d\)/);
  await expect(stops.nth(2)).toContainText(/Admiral.*Buy from your ship.*200 tellurium/);
  await expect(stops.nth(3)).toContainText(/Sail home to Scrimshaw, 6 leagues.*Vat's Up:.*madder/);
  for (const h of await page.locator("#page h1, #page h2").all()) await expect(h.locator(".qhelp")).toHaveCount(1);
  await page.click('[data-k="supply:send"]');
  await expect(page.locator(".sr-qr")).toBeVisible();
  await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: (t: string) => { (window as never as { said: string }).said = t; return Promise.resolve(); } } }); });
  await page.click('[data-k="supply:link"]');
  const link = await page.evaluate(() => (window as never as { said: string }).said);
  expect(link).toMatch(/^https:\/\/barnacle\.here\/supply#1~\d+,Scrimshaw~/);
  const file = (n: string) => readFileSync(new URL(`../../docs/site/${n}`, import.meta.url), "utf8");
  await page.route("https://barnacle.here/**", (r) => { const p = new URL(r.request().url()).pathname, f = ({ "/supply": "supply/page.html", "/supply/page.js": "supply/page.js", "/supply/page.css": "supply/page.css", "/phone/app.css": "phone/app.css" } as Record<string, string>)[p]; return f ? r.fulfill({ contentType: f.endsWith("html") ? "text/html" : f.endsWith("js") ? "text/javascript" : "text/css", body: file(f) }) : r.fulfill({ status: 404 }); });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(link);
  await expect(page.locator("#island")).toHaveText("Scrimshaw");
  await page.click("#next"); await page.click("#next");
  await expect(page.locator("#island")).toHaveText("Admiral");
  const left = await page.locator("#left").textContent();
  await page.locator(".tick", { hasText: "200 tellurium" }).click();
  await expect(page.locator(".tick", { hasText: "200 tellurium" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.locator("#left").textContent()).not.toBe(left);
  await page.click("#dear");
  await expect(page.locator(".dearer").first()).toBeVisible();
  await page.reload();
  await expect(page.locator(".tick", { hasText: "200 tellurium" })).toHaveAttribute("aria-pressed", "true"); // kept on the phone
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("without shoppes it says what's needed first", async ({ page }) => {
  await start(page, false);
  await expect(page.locator("#page")).toContainText("Add your shoppes first");
});
