// The Supply run in Barnacle for Business: what to get, one thing by itself, the trip, and the list for the phone. All made up.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { fakeNative } from "./fake-native";
import { seedShoppes, seedSupply } from "./shoppe-world";
import { SUPPLY_MARKET } from "./supply-seed";

const card = (page: Page, title: string) => page.locator(".hp", { has: page.locator("h2", { hasText: title }) });
const row = (page: Page, item: string) => card(page, "What to get").locator("tbody tr", { has: page.locator(".thing", { hasText: new RegExp(`^${item}$`) }) });
async function start(page: Page, seed = true) {
  await fakeNative(page, { market: { emerald: SUPPLY_MARKET }, settings: { ivt_business_window: "pengybr@emerald", ivt_seen_business: "1" } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/business.html");
  if (seed) { await page.evaluate(seedShoppes); await page.evaluate(seedSupply); await page.evaluate(() => localStorage.setItem("ivt_supply", JSON.stringify({ emerald: { ...JSON.parse(localStorage.getItem("ivt_supply") ?? "{}").emerald, home: "Scrimshaw Island" } }))); }
  await page.reload();
  await page.click('[data-page="supply"]');
}

test("says what to do for each thing, within the limit, and every heading has a ?", async ({ page }) => {
  await start(page);
  await expect(row(page, "Nettle")).toContainText(/200Check the bid.*Bowditch, 5 leagues.*Worth it up to 114\. The dock asks 122/);
  await expect(row(page, "Tellurium")).toContainText(/200Buy.*Admiral, 6 leagues.*Pay up to 30/);
  await expect(row(page, "Hemp")).toContainText("Buy at home");
  await expect(row(page, "Iron")).toContainText(/Check the bid.*Scrimshaw/);
  await expect(row(page, "Yellow dye")).toContainText(/Buy ready made.*Making it costs/);
  await expect(row(page, "Red dye")).toContainText(/Make it.*At Vat's Up.*Ready made costs 1,400/);
  await expect(row(page, "Madder")).toContainText(/400Buy/);
  await expect(row(page, "Lobelia")).toContainText(/Buy|Bid|merchants/);
  // With the bar down nobody sails, and up it goes far for less
  const far = page.getByLabel("The most leagues to sail home");
  await far.fill("0");
  await expect(row(page, "Tellurium")).not.toContainText("Admiral");
  await far.fill("12");
  await page.getByLabel("Cost per league in PoE").fill("40");
  await page.getByLabel("Cost per league in PoE").press("Tab");
  await page.reload(); await page.click('[data-page="supply"]');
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
  await expect(page.locator(".bz-title h1").last()).toContainText("Tellurium");
  await page.reload(); await page.click('[data-page="supply"]');
  await expect(bid).toHaveValue("106");
});

test("one thing: the high bid you saw, needing it now, choosing another way and leaving it out", async ({ page }) => {
  await start(page);
  await row(page, "Nettle").click();
  const bid = card(page, "Is a bid ticket worth it?"), ways = card(page, "Every way to get it");
  await expect(ways).toContainText("Past your limit"); // Armstrong
  await bid.getByLabel("High bid you saw for nettle on Bowditch").fill("105");
  await bid.getByLabel("High bid you saw for nettle on Bowditch").press("Tab");
  await expect(bid).toContainText(/Bid ticket fee−1,060/);
  await expect(bid).toContainText(/Moving it home, 5 leagues−150/);
  await expect(bid).toContainText(/Worth it\+2,065/);
  await bid.getByLabel("High bid you saw for nettle on Bowditch").fill("130");
  await bid.getByLabel("High bid you saw for nettle on Bowditch").press("Tab");
  await expect(bid).toContainText("Not worth it");
  await expect(page.locator(".bz-title .way")).toHaveText("Buy");
  await bid.getByLabel("High bid you saw for nettle on Bowditch").fill("");
  await bid.getByLabel("High bid you saw for nettle on Bowditch").press("Tab");
  await expect(page.locator(".bz-title .way")).toHaveText("Check the bid");
  await bid.getByLabel("When do you need it?").selectOption("now");
  await expect(page.locator(".bz-title .way")).toHaveText("Buy");
  await ways.locator("tr", { hasText: "Buy on Bowditch" }).getByRole("button", { name: "Choose" }).click();
  await expect(ways.locator("tr", { hasText: "Buy on Bowditch" })).toContainText("Chosen");
  await page.getByRole("button", { name: "Let Barnacle choose" }).click();
  await expect(ways.locator("tr", { hasText: "Buy on Admiral" })).toContainText("Chosen");
  for (const h of await page.locator("#page h2").all()) await expect(h.locator(".qhelp")).toHaveCount(1);
  await page.getByRole("button", { name: "Leave it out" }).click();
  await expect(row(page, "Nettle")).toHaveCount(0);
  await page.getByRole("button", { name: "Put back" }).click();
  await expect(row(page, "Nettle")).toHaveCount(1);
});

test("adds something, and switches from ready made to making it", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "Add something" }).click();
  await page.getByLabel("What to get", { exact: true }).fill("nothing real");
  await page.getByLabel("How many").fill("40");
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(card(page, "Add something to get")).toContainText('I don\'t know "nothing real"');
  await page.getByLabel("What to get", { exact: true }).fill("weld");
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(row(page, "Weld")).toContainText("40");
  await row(page, "Yellow dye").click();
  await page.getByRole("button", { name: "Make it instead" }).click();
  await expect(page.locator(".bz-title .way")).toHaveText("Make it");
  await page.getByRole("button", { name: "‹ What to get" }).click();
  await expect(row(page, "Weld")).toContainText("440"); // 400 for the dye
  await page.getByRole("button", { name: "Clear these" }).click();
  await expect(row(page, "Weld")).toContainText("400");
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
