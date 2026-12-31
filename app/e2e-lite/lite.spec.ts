// Barnacle Lite: the app as a web page. The chat log is a real file the browser reads again as it grows; only the box to
// pick it is played (a test can't click that).
import { expect, test, type FrameLocator, type Page } from "@playwright/test";

const LOG = "Pengybr_emerald_chat.txt";
const PLAYED = `====== 2026/12/11 ======
[21:00:00] Going aboard the Hot Carp...
[21:01:00] This vessel is now Pillaging.
[21:05:00] You intercepted the Sloop 'Grumpy Herring'!
[21:06:00] Hot Carp has grappled Grumpy Herring. A melee breaks out between the crews!
[21:06:30] Seaspray swings a devious blow against Lazy Jack, jarring some treasure loose!
[21:07:00] The victors plundered 6,480 pieces of eight from the defeated vessel.
`;
const PILLAGE = `[22:00:00] Going aboard the Soggy Biscuit...
[22:00:10] This vessel is now Pillaging.
[22:00:20] Starrybilge has come aboard.
[22:05:00] You intercepted the Sloop 'Mean Mackerel'!
[22:06:00] Soggy Biscuit has grappled Mean Mackerel. A melee breaks out between the crews!
[22:06:30] Starrybilge swings a devious blow against Lazy Jack, jarring some treasure loose!
[22:06:31] Starrybilge swings a devious blow against Lazy Jack, jarring some treasure loose!
[22:06:32] Mollybilge executes a masterful strike against Salty Sue, who drops some treasure in surprise!
[22:07:00] The victors plundered 6,480 pieces of eight from the defeated vessel.
[22:07:01] Ye received 1,215 pieces of eight as your initial cut of the booty!
`;

/** The player's files, in the browser's own storage for this site, and the box that picks one. */
async function files(page: Page) {
  await page.addInitScript(() => {
    const w = window as any, dir = () => navigator.storage.getDirectory();
    w.__write = async (name: string, text: string, fresh = false) => {
      const h = await (await dir()).getFileHandle(name, { create: true }), out = await h.createWritable({ keepExistingData: !fresh });
      await out.write({ type: "write", position: fresh ? 0 : (await h.getFile()).size, data: text });
      await out.close();
    };
    w.showOpenFilePicker = async () => {
      const name = localStorage.getItem("__pick");
      if (!name) throw new DOMException("closed", "AbortError");
      return [await (await dir()).getFileHandle(name)];
    };
  });
}
const write = (page: Page, name: string, text: string, fresh = false) => page.evaluate(([n, t, f]) => (window as any).__write(n, t, f), [name, text, fresh] as const);
const pick = (page: Page, name: string) => page.evaluate((n) => localStorage.setItem("__pick", n), name);
const app = (page: Page): FrameLocator => page.frameLocator("#frame iframe");
/** A second visit: past the pretend pillage, and with a log to choose. */
async function ready(page: Page, name = LOG, text = PLAYED) {
  await files(page);
  await page.goto("/try");
  await write(page, name, text, true);
  await pick(page, name);
  await page.evaluate(() => localStorage.setItem("ivt_lite_seen", "1"));
  await page.reload();
  const a = app(page);
  await a.getByRole("button", { name: "Choose my chat log" }).click();
  return a;
}
const errors: string[] = [];
test.beforeEach(({ page }) => {
  errors.length = 0;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
});
test.afterEach(() => { expect(errors).toEqual([]); });

test("opens with the pretend pillage, then asks for your own chat log, and counts as the game writes it", async ({ page }) => {
  const counted: string[] = [];
  page.on("request", (r) => { if (r.method() === "POST") counted.push(new URL(r.url()).search); });
  await files(page);
  await page.goto("/try");
  await write(page, LOG, PLAYED, true);
  await pick(page, LOG);
  const a = app(page);
  await expect(a.locator("#practice")).toContainText("Example · 1 of 6"); // by itself
  await expect(a.locator("#terms")).toBeHidden();
  await expect(a.locator("#guide")).toBeHidden();
  for (let i = 0; i < 5; i++) await a.locator("#practice button", { hasText: /^Next$/ }).click();
  await expect(a.locator(".pr-say")).toContainText("I write each /pay for you to copy");
  await a.getByRole("button", { name: "Now try it with your own chat log" }).click();
  await expect(a.locator("#lite-own")).toContainText("It stays on this computer.");
  await a.getByRole("button", { name: "Choose my chat log" }).click();
  await expect(a.locator("#lite-own h1")).toContainText("Ahoy, Pengybr!");
  expect(counted).toEqual(["?what=visit", "?what=demo", "?what=log"]);
  await expect(a.locator(".first-look")).toContainText("Your last pillage");
  await a.getByRole("button", { name: "Show me Barnacle" }).click();
  await a.locator('.tabs [data-tab="pillage"]').click();
  await expect(a.locator("#greedy-rows")).toBeEmpty(); // the old pillage isn't counted again
  await page.waitForTimeout(1500);
  await write(page, LOG, PILLAGE);
  await expect(a.locator("#greedy-rows")).toContainText("Starrybilge", { timeout: 15_000 });
  await expect(a.locator("#greedy-cmds")).toContainText("/pay Starrybilge 10000");
});

test("Copy hands over the whole /pay line, and it's ticked off once the game says it went through", async ({ page }) => {
  const a = await ready(page);
  await a.getByRole("button", { name: "Show me Barnacle" }).click();
  await page.waitForTimeout(1500);
  await write(page, LOG, PILLAGE);
  await a.locator('.tabs [data-tab="pillage"]').click();
  const lines = a.locator("#greedy-cmds li");
  await expect(lines).toHaveCount(2, { timeout: 15_000 });
  await lines.filter({ hasText: "Starrybilge" }).getByRole("button").click();
  await expect(a.locator("#pay-status")).toContainText("Copied /pay Starrybilge 10000"); // copying takes a moment
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("/pay Starrybilge 10000");
  await write(page, LOG, "[22:09:00] Success: 10,000 pieces of eight sent to Starrybilge.\n");
  await expect(lines).toHaveCount(1, { timeout: 15_000 });
  await expect(lines).toContainText("Mollybilge");
  await expect(a.locator("#pay-btn")).toBeHidden();
});

test("the next visit carries on with the same log, and with what was written meanwhile", async ({ page }) => {
  const a = await ready(page);
  await a.getByRole("button", { name: "Show me Barnacle" }).click();
  await page.waitForTimeout(1500);
  await page.goto("/lite"); // away
  await page.goto("/help");
  await write(page, LOG, PILLAGE);
  await page.goto("/try");
  await expect(app(page).locator("#lite-own")).toBeHidden();
  await app(page).locator('.tabs [data-tab="pillage"]').click();
  await expect(app(page).locator("#greedy-rows")).toContainText("Starrybilge", { timeout: 15_000 });
});

test("every part only the Windows app has carries its badge, with Barney's note and the download", async ({ page }) => {
  const a = await ready(page);
  await a.getByRole("button", { name: "Show me Barnacle" }).click();
  await expect(a.locator("#tab-warnings .lite-badge").first()).toBeVisible();
  for (const [tab, name] of [["pillage", "Pay everyone in one go"], ["damage", "Count hits with shortcuts"], ["crew", "Jobbers' skills"], ["settings", "Dock beside the game"]]) {
    await a.locator(`.tabs [data-tab="${tab}"]`).click();
    await a.locator(".lite-badge", { hasText: name }).click();
    await expect(a.locator("#lite-note h1")).toHaveText("The Windows app does this for you");
    await expect(a.locator("#lite-note .lite-get")).toHaveAttribute("href", "https://apps.microsoft.com/detail/9NTN6SD06B56");
    await a.getByRole("button", { name: "Stay here" }).click();
  }
  await a.locator("#you-btn").click();
  await a.locator("#you-page").click();
  await expect(a.locator("#lite-note")).toBeVisible();
  // And nothing in sight that would only fail
  for (const id of ["#signin-btn", "#autoplank", "#fw-what", "#update-check", "#pay-btn", "#lists-join-btn", "#greedy-post"]) await expect(a.locator(id)).toBeHidden();
});

test("a file that isn't a chat log is refused, and one with another name asks who you are", async ({ page }) => {
  const a = await ready(page, "shopping.txt", "eggs\nrum\n");
  await expect(a.locator("#lite-own .bad")).toContainText("doesn't look like a Puzzle Pirates chat log");
  await write(page, "mylog.txt", PLAYED, true);
  await pick(page, "mylog.txt");
  await a.getByRole("button", { name: "Choose my chat log" }).click();
  await expect(a.locator("#lite-own h1")).toHaveText("Whose chat log is this?");
  await a.getByRole("textbox", { name: "Your pirate" }).fill("tangbarrel");
  await a.locator("#lite-own select").selectOption("Cerulean");
  await a.getByRole("button", { name: "That's me" }).click();
  await expect(a.locator("#lite-own h1")).toContainText("Ahoy, Tangbarrel!");
  await expect(a.locator("#who")).toHaveText("Tangbarrel");
});

test("a browser that can't keep reading a file says so, and still shows the last pillage", async ({ page }) => {
  await page.addInitScript(() => { delete (window as any).showOpenFilePicker; localStorage.setItem("ivt_lite_seen", "1"); });
  await page.goto("/try");
  const a = app(page);
  await expect(a.locator("#lite-own")).toContainText("Open barnacle.here/try in Chrome or Edge");
  const box = page.waitForEvent("filechooser");
  await a.getByRole("button", { name: "Show my last pillage" }).click();
  await (await box).setFiles({ name: LOG, mimeType: "text/plain", buffer: Buffer.from(PLAYED) });
  await expect(a.locator(".first-look")).toContainText("on the Hot Carp");
});

test("only one of two pages counts, and the other can take over", async ({ page, context }) => {
  const a = await ready(page);
  await a.getByRole("button", { name: "Show me Barnacle" }).click();
  const other = await context.newPage();
  await files(other);
  await other.goto("/try");
  await expect(app(other).locator("#who")).toHaveText("Pengybr");
  await expect(a.locator("h1")).toHaveText("Barnacle is open in another window");
  await a.getByRole("button", { name: "Use it here instead" }).click();
  await expect(a.locator("#who")).toHaveText("Pengybr");
  await expect(app(other).locator("h1")).toHaveText("Barnacle is open in another window");
});

test("a blocklist made here is saved as the app's own kind of file, and opens again", async ({ page }) => {
  await files(page);
  await page.goto("/try");
  await page.evaluate(() => { localStorage.setItem("ivt_lite_seen", "1"); localStorage.setItem("ivt_mylist", JSON.stringify({ name: "My list", sharedId: null, entries: [{ pirate: "Badegg", ocean: "Emerald", reason: "Left mid-battle", addedBy: "", addedAt: 0 }] })); });
  await page.reload();
  const a = app(page);
  await a.getByRole("button", { name: "Not now" }).click();
  await a.locator("#mute-panel-btn").click();
  const saving = page.waitForEvent("download");
  await a.locator("#mu-save").click();
  const file = await (await saving).path(), text = await (await import("node:fs/promises")).readFile(file, "utf8");
  expect(JSON.parse(text)).toEqual({ format: "barnacle-blocklist", version: 1, pirates: [{ pirate: "Badegg", ocean: "Emerald", reason: "Left mid-battle" }] });
  const box = page.waitForEvent("filechooser");
  await a.locator("#mu-open").click();
  await (await box).setFiles({ name: "list.json", mimeType: "application/json", buffer: Buffer.from(text.replace("Badegg", "Worseegg")) });
  await expect(a.locator("#mu-names")).toContainText("Worseegg");
});

test("on a phone it plays the pretend pillage and says where to go on", async ({ browser }) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, baseURL: "http://localhost:4174", userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36" });
  const page = await c.newPage();
  await page.goto("/try");
  const a = app(page);
  await expect(a.locator("#practice")).toContainText("Example · 1 of 6");
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await a.locator("#practice button", { hasText: "Skip" }).click();
  await expect(a.locator("#lite-own")).toContainText("on the computer you play on");
  await expect(a.getByRole("button", { name: "Choose my chat log" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await c.close();
});

test("asks nobody but barnacle.here for anything, counts with a word only, and never sends a line of the log", async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (r) => { if (/^https?:/.test(r.url())) asked.push(`${r.method()} ${r.url()} ${r.postData() ?? ""}`); });
  const a = await ready(page);
  await a.getByRole("button", { name: "Show me Barnacle" }).click();
  await page.waitForTimeout(1500);
  await write(page, LOG, PILLAGE);
  await a.locator('.tabs [data-tab="pillage"]').click();
  await expect(a.locator("#greedy-rows")).toContainText("Starrybilge", { timeout: 15_000 });
  await page.waitForTimeout(6000); // the app looks for updates after five seconds
  await a.getByRole("button", { name: /Pay everyone/ }).click();
  await a.locator("#lite-note a.lite-get").evaluate((link) => { link.addEventListener("click", (e) => e.preventDefault()); (link as HTMLElement).click(); });
  const sent = asked.filter((l) => l.startsWith("POST"));
  expect(sent).toEqual(["visit", "visit", "log", "get"].map((w) => `POST http://localhost:4174/try/count?what=${w} `)); // opened twice, and the demo was skipped
  for (const line of asked) { if (sent.includes(line)) continue; expect(line).toMatch(/^GET http:\/\/localhost:4174\//); expect(line).not.toMatch(/Pengybr|Starrybilge|Biscuit/i); }
});
