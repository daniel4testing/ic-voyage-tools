// The full history (2.0): its own window, and its small parts in the main one.
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";
import { seedRuns } from "./history-seed";

const WHO = "pengybr@emerald", CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = { windows: [PENGYBR], files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" }, settings: { ivt_log_paths: JSON.stringify({ [WHO]: CHAT }), ivt_checklist_hidden: "1" } };
const quiet = (page: Page) => { const errors: string[] = []; page.on("pageerror", (e) => errors.push(String(e))); return errors; };

/** The history window with made-up runs in it. */
async function history(page: Page, count: number) {
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/history.html");
  await page.evaluate(seedRuns, { count, who: WHO });
  await page.evaluate((w) => localStorage.setItem("ivt_history_window", w), WHO);
  await page.reload();
  await expect(page.locator("#list .tw").first()).toBeVisible();
}
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const kpi = (page: Page, text: string) => page.locator("#kpis div", { hasText: text }).locator("b");
const edits = (page: Page) => page.evaluate(() => new Promise<any[]>((resolve) => {
  const r = indexedDB.open("barnacle-history-edits", 1);
  r.onsuccess = () => { const g = r.result.transaction("edits").objectStore("edits").getAll(); g.onsuccess = () => { r.result.close(); resolve(g.result); }; };
}));

test("two thousand pillages open quickly, 50 at a time, and the choices filter them", async ({ page }) => {
  const errors = quiet(page);
  await history(page, 2000);
  await button(page, "All").click();
  await expect(page.locator("#list .tw")).toHaveCount(50);
  await page.locator('[data-k="more"]').click();
  await expect(page.locator("#list .tw")).toHaveCount(100);
  const before = Number(await page.evaluate(() => document.body.dataset.ready));
  await page.selectOption("#route", "Osprey");
  await expect.poll(async () => Number(await page.evaluate(() => document.body.dataset.ready))).toBeLessThan(before);
  await button(page, "Jobbing").click();
  await expect(page.locator("#list .pill").first()).toContainText("Jobbing for Marrowind");
  expect(errors).toEqual([]);
});

test("Edit keeps the game's number, labels the run, and Put back takes the label off again", async ({ page }) => {
  await history(page, 6);
  await page.locator("#list .tw").first().click();
  await button(page, "Edit this pillage").click();
  const cut = page.getByLabel("PoE per pirate, battle 1"), game = await cut.inputValue();
  await cut.fill("lots");
  await button(page, "Save changes").click();
  await expect(page.getByRole("alert")).toHaveText("Use numbers only here.");
  await cut.fill("9,999");
  await expect(page.locator(".was").filter({ hasText: `Game: ${game}` })).toBeVisible();
  await button(page, "Save changes").click();
  await expect(page.locator("#list .pill").first()).toHaveText("Some numbers edited");
  await expect(page.locator("#list .det")).toContainText("9,999");
  await button(page, "Edit this pillage").click();
  await button(page, "Put back").click();
  await expect(cut).toHaveValue(game);
  await button(page, "Save changes").click();
  await expect(page.locator("#list .det")).not.toContainText("9,999");
  await expect(page.locator("#list .pill")).toHaveCount(0);
});

test("every number changed: Manually edited", async ({ page }) => {
  await history(page, 1);
  await page.locator("#list .tw").first().click();
  await button(page, "Edit this pillage").click();
  await expect(page.locator(".editing")).toBeVisible();
  for (const input of await page.locator('.editing input[inputmode="numeric"]').all()) if (await input.evaluate((x: HTMLInputElement) => x.dataset.game)) await input.fill("7,777,777");
  await page.getByLabel("Length").fill("2h 5m");
  await button(page, "Save changes").click();
  await expect(page.locator("#list .pill")).toHaveText("Manually edited");
});

test("deleting one or several can be undone, and they wait in Recently deleted", async ({ page }) => {
  await history(page, 6);
  const rows = page.locator("#list .tw"), all = await rows.count();
  await rows.first().click();
  await page.locator("#list .det").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(rows).toHaveCount(all - 1);
  await page.locator("#undo").getByRole("button", { name: "Undo" }).click();
  await expect(rows).toHaveCount(all);

  await button(page, "Select").click();
  await page.locator("#list .ck").nth(0).check();
  await page.locator("#list .ck").nth(1).check();
  await page.locator(".selbar").getByRole("button", { name: "Delete" }).click();
  await expect(rows).toHaveCount(all - 2);
  await button(page, "Recently deleted (2)").click();
  await button(page, "Put back").first().click();
  await expect(button(page, "Put back")).toHaveCount(1);
  await button(page, "Back to the pillages").click();
  await expect(rows).toHaveCount(all - 1);
});

test("a run nobody named yet doesn't count until you say who ran it", async ({ page }) => {
  await history(page, 8);
  const runs = kpi(page, "pillages"), before = Number(await runs.first().textContent());
  await expect(page.locator("#list .askrow")).toHaveCount(1);
  await page.locator("#list .askrow").getByRole("button", { name: "Me", exact: true }).click();
  await expect(page.locator("#list .askrow")).toHaveCount(0);
  await expect(runs.first()).toHaveText(String(before + 1));
});

test("Kraken's blood, a note and the route are added from the list", async ({ page }) => {
  await history(page, 1);
  await page.locator("#list .tw").first().click();
  const yes = page.locator("#list .det .yn").first().getByRole("button", { name: "Yes" });
  const was = await yes.getAttribute("aria-pressed");
  await yes.click();
  await expect(yes).toHaveAttribute("aria-pressed", String(was !== "true"));
  await page.locator("#list .det").getByRole("button", { name: "Add", exact: true }).first().click();
  await page.getByLabel(/^Note for battle/).fill("Fast one");
  await page.keyboard.press("Enter");
  await expect(page.locator("#list .det")).toContainText("Fast one");
  await page.locator('[data-k^="route:"]').click();
  await page.getByLabel("Route name").fill("Night run");
  await page.getByLabel("Start island").fill("green");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Start island")).toHaveValue("Greenwich Island");
  await page.locator(".route-form").getByRole("button", { name: "Save" }).click();
  await expect(page.locator("#list .det")).toContainText("Night run, Greenwich");
});

test("Atlantis shows totals and takes the booty; Kraken shows who brought what", async ({ page }) => {
  await history(page, 6);
  await button(page, "Atlantis").click();
  await page.locator("#list .tw").first().click();
  await expect(page.locator("#list .det")).toContainText("Treasure Haul, all segments");
  await page.locator('[data-k^="booty2:"]').click();
  await page.getByLabel("Sunken boxes").fill("many");
  await page.locator(".booty-form").getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".booty-form")).toContainText("Use numbers only here.");
  await page.getByLabel("Sunken boxes").fill("4,321");
  await page.locator(".booty-form").getByRole("button", { name: "Save" }).click();
  await expect(page.locator("#list .det")).toContainText("4,321");
  await button(page, "Kraken").click();
  await page.locator("#list .tw").first().click();
  await expect(page.locator("#list .det")).toContainText("Who brought what");
});

test("Edit takes each chest type of an Atlantis run, saved before or not, and adds no label", async ({ page }) => {
  await history(page, 14);
  await button(page, "Atlantis").click();
  for (const i of [0, 1, 2]) { // some of these have a booty already, some don't
    await page.locator("#list .tw").nth(i).click();
    await button(page, "Edit this run").click();
    const opened = await page.getByLabel("Chests opened").inputValue();
    await page.getByLabel("Sunken boxes").fill("many");
    await button(page, "Save changes").click();
    await expect(page.getByRole("alert")).toHaveText("Use numbers only here.");
    await page.getByLabel("Sunken boxes").fill(`4,32${i}`);
    await page.getByLabel("Ancient lockers").fill("210");
    await page.getByLabel("Antediluvian chests").fill("98");
    if (!i) await page.locator(".editing").screenshot({ path: "test-results/edit-atlantis.png" });
    await button(page, "Save changes").click();
    await expect(page.locator("#list .det")).toContainText(`4,32${i}`);
    await expect(page.locator("#list .det")).toContainText("210");
    await expect(page.locator("#list .pill", { hasText: "edited" })).toHaveCount(0);
    await button(page, "Edit this run").click();
    await expect(page.getByLabel("Chests opened")).toHaveValue(opened);
    await expect(page.getByLabel("Antediluvian chests")).toHaveValue("98");
    await button(page, "Cancel").click();
    await page.locator("#list .tw").nth(i).click();
  }
});

test("the booty can still be added after the ship leaves the hunt", async ({ page }) => {
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_mode: "smh" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="hunt"]');
  await append(page, CHAT, "[21:20:00] The mercenaries have taken 2 Sunken box as their share last round.\n");
  await expect(page.locator("#booty-card")).toBeVisible();
  await append(page, CHAT, "[21:30:00] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n");
  await expect(page.locator("#mode-banner")).toBeVisible();
  await append(page, CHAT, "[21:30:05] This vessel is now Evading.\n");
  await expect(page.locator("#mode-banner")).toBeHidden();
  await page.locator("#booty-card summary").click();
  await page.fill("#booty-sunken", "1,234");
  await page.locator("#booty-form").getByRole("button", { name: "Save to this hunt" }).click();
  await append(page, CHAT, "[21:40:00] Pengybr is dividing the booty.\n[21:40:05] The booty has been divided!\n");
  await expect.poll(async () => (await edits(page))[0]?.booty?.sunken).toBe(1234);
  await expect(page.locator("#booty-sunken")).toHaveValue("1,234");
});

test("something saved while you type waits until you're done", async ({ page, context }) => {
  await history(page, 3);
  await page.locator("#list .tw").first().click();
  await button(page, "Edit this pillage").click();
  await page.getByLabel("PoE per pirate, battle 1").fill("1234");
  const other = await context.newPage();
  await other.goto("/history.html");
  await other.evaluate(() => new BroadcastChannel("barnacle-history").postMessage(1));
  await page.waitForTimeout(300);
  await expect(page.getByLabel("PoE per pirate, battle 1")).toHaveValue("1234");
});

// ---------- The main window ----------

const PILLAGE = "[21:01:00] This vessel is now Pillaging.\n[21:01:30] Marrowind has come aboard.\n[21:01:31] Newbie has come aboard.\n[21:02:00] You intercepted the Sloop 'Grim Eel'!\n"
  + "[21:05:00] The victors plundered 9,000 pieces of eight from the defeated vessel.\n[21:05:00] Ye received 659 pieces of eight as your initial cut of the booty!\n";
const DIVIDED = "[21:20:00] Pengybr is dividing the booty.\n[21:20:10] You received 700 pieces of eight as your cut of the booty!\n[21:20:10] The booty has been divided!\n";

test("Kraken's blood and the route go with the pillage, and the next one starts empty", async ({ page }) => {
  const errors = quiet(page);
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
  await expect(page.locator("#extra-card")).toBeHidden();
  await append(page, CHAT, PILLAGE);
  await expect(page.locator("#kb-which")).toHaveText("Battle 1, Grim Eel"); // the app opens the Damage tab by itself when a battle starts
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#kb-yes");
  await page.click("#route-change");
  await page.getByLabel("Route name").fill("Osprey");
  await page.getByLabel("Finish island").fill("gaunt");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.locator("#route-form").getByRole("button", { name: "Save route" }).click();
  await expect(page.locator("#route-name")).toHaveText("Route: Osprey");
  await append(page, CHAT, DIVIDED);
  await expect.poll(async () => (await edits(page))[0]).toMatchObject({ who: WHO, route: "Osprey", to: "Gauntlet Island", kb: { 0: true } });
  await page.click("#view-history");
  await expect(page.locator("#history-stats")).toContainText("Kraken's blood, 1 battle recorded", { timeout: 6000 });
  await expect(page.locator("#history-list li").first()).toContainText("1,359");
  await expect(page.locator("#history-list li").first()).toContainText("Osprey");
  await append(page, CHAT, PILLAGE.replaceAll("[21:", "[22:"));
  await expect(page.locator("#route-name")).toHaveText("Route");
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#view-now");
  await expect(page.locator("#kb-yes")).toHaveAttribute("aria-pressed", "false");
  expect(errors).toEqual([]);
});

test("Open full history opens the window for the pirate you follow", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#view-history");
  await page.click("#history-full");
  expect(await page.evaluate(() => localStorage.getItem("ivt_history_window"))).toBe(WHO);
  expect(await page.evaluate(() => (window as any).__calls.some(([c]: [string]) => c === "open_history_window"))).toBe(true);
});

test("from the Atlantis tab it opens on Atlantis", async ({ page }) => {
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_mode: "smh" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="hunt"]');
  await button(page, "Your past Atlantis runs").click();
  await page.goto("/history.html");
  await expect(button(page, "Atlantis")).toHaveAttribute("aria-pressed", "true");
});

test("the Crew tab says who sailed with you before; a run deleted in the window leaves the short list", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, PILLAGE + DIVIDED);
  await page.click('.tabs [data-tab="crew"]');
  await expect(page.locator(".sailed").first()).toHaveText("Sailed with you once.", { timeout: 6000 });
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#view-history");
  await expect(page.locator("#history-list li")).toHaveCount(1);
  const win = await page.context().newPage();
  await win.goto("/history.html");
  await win.evaluate((w) => localStorage.setItem("ivt_history_window", w), WHO);
  await win.reload();
  await win.locator("#list .tw").first().click();
  await win.locator("#list .det").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator("#history-list li")).toHaveCount(0, { timeout: 6000 });
});

test("past runs are added from the chat log once", async ({ page }) => {
  await fakeNative(page, { ...world, files: { [CHAT]: `====== 2026/12/20 ======\n[20:59:00] Going aboard the Hot Carp...\n${PILLAGE}${DIVIDED}` } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#view-history");
  await page.click("#history-old");
  await expect(page.locator("#history-old-status")).toHaveText("Added 1 past run. See them in the full history.");
  await page.click("#history-old");
  await expect(page.locator("#history-old-status")).toHaveText("No past runs found that aren't already here.");
});

test("an Atlantis booty is read from a pasted picture, inside the app's content policy", async ({ page }) => {
  const errors = quiet(page), csp = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8")).app.security.csp;
  await page.route("**/*", async (r) => { const x = await r.fetch(); await r.fulfill({ response: x, headers: { ...x.headers(), "content-security-policy": csp } }); });
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_mode: "smh" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="hunt"]');
  await expect(page.locator("#booty-card")).toBeHidden();
  await append(page, CHAT, "[21:20:00] Ye received 1,500 pieces of eight from treasure recently hauled aboard!\n[21:20:00] The mercenaries have taken 2 Sunken box as their share last round.\n");
  await page.locator("#booty-card summary").click();
  // A table like the game's, with made-up numbers
  await page.evaluate(async () => {
    const c = document.createElement("canvas"), g = c.getContext("2d")!;
    c.width = 1000; c.height = 180;
    g.fillStyle = "#d3d1ac"; g.fillRect(0, 0, 1000, 180);
    g.fillStyle = "#111"; g.font = "14px sans-serif";
    ([["Sunken box", 1234, 5, 2], ["Ancient locker", 867, 10, 4], ["Antediluvian chest", 512, 15, 6]] as const).forEach(([name, n, kg, l], i) => {
      const y = 60 + i * 34;
      g.textAlign = "left"; g.fillText(name, 60, y);
      g.textAlign = "right"; [n, n * kg, n * l].forEach((v, k) => g.fillText(v.toLocaleString("en-US"), 480 + k * 185, y));
    });
    g.textAlign = "left"; g.fillText("Coffers", 900, 30); g.fillText("1,442,988", 890, 56); g.fillText("20,515", 890, 110);
    const blob = await new Promise<Blob>((done) => c.toBlob((b) => done(b!)));
    const data = new DataTransfer();
    data.items.add(new File([blob], "booty.png", { type: "image/png" }));
    document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data }));
  });
  await expect(page.locator("#booty-read")).toHaveText("Check the numbers, then save.", { timeout: 30_000 });
  await expect(page.locator("#booty-sunken")).toHaveValue("1,234");
  await expect(page.locator("#booty-ancient")).toHaveValue("867");
  await expect(page.locator("#booty-antediluvian")).toHaveValue("512");
  await expect(page.locator("#booty-poe")).toHaveValue("1,442,988");
  await page.locator("#booty-form").getByRole("button", { name: "Save to this hunt" }).click();
  await expect.poll(async () => (await edits(page))[0]?.booty).toEqual({ sunken: 1234, ancient: 867, antediluvian: 512, poe: 1442988 });
  expect(errors).toEqual([]);
});

for (const width of [360, 280]) test(`nothing sticks out at ${width} px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 900 });
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, PILLAGE);
  await expect(page.locator("#kb-which")).toHaveText("Battle 1, Grim Eel");
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#route-change");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.click("#view-history");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("the history moves to another PC in a file, and loading it twice adds nothing", async ({ page, browser }) => {
  const errors = quiet(page);
  await history(page, 12);
  await button(page, "All").click();
  const runs = await kpi(page, "pillages").first().textContent().catch(() => null);
  const [file] = await Promise.all([page.waitForEvent("download"), button(page, "Save to a file").click()]);
  expect(file.suggestedFilename()).toMatch(/^Barnacle history pengybr emerald \d{4}-\d\d-\d\d\.json$/);
  const saved = JSON.parse(readFileSync(await file.path(), "utf8"));
  const other = await (await browser.newContext()).newPage();
  await other.setViewportSize({ width: 1180, height: 860 });
  await other.goto("/history.html");
  await other.evaluate((w) => localStorage.setItem("ivt_history_window", w), WHO);
  await other.reload();
  const load = (text: string) => other.locator("#file-pick").setInputFiles({ name: "h.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await load(JSON.stringify(saved));
  await expect(other.locator("#file-status")).toHaveText(`${saved.runs.length} runs added.`);
  await button(other, "All").click();
  await expect(other.locator("#list .tw")).toHaveCount(await page.locator("#list .tw").count());
  if (runs) await expect(kpi(other, "pillages").first()).toHaveText(runs);
  expect((await edits(other)).length).toBe(saved.edits.length);
  await load(JSON.stringify(saved));
  await expect(other.locator("#file-status")).toHaveText(`Nothing new in that file. ${saved.runs.length} already here.`);
  await load(JSON.stringify({ ...saved, who: "tangbarrel@emerald" }));
  await expect(other.locator("#file-status")).toContainText("the history of tangbarrel on emerald");
  await load("hello");
  await expect(other.locator("#file-status")).toHaveText("That isn't a history file from Barnacle.");
  await other.context().close();
  expect(errors).toEqual([]);
});

test("a run can be kept off your page, once you have one", async ({ page }) => {
  await history(page, 3);
  await button(page, "All").click();
  await page.locator("#list .tw").first().click();
  await expect(button(page, "Edit this pillage")).toBeVisible();
  await expect(button(page, "Hide from my page")).toHaveCount(0);
  await page.evaluate((w) => localStorage.setItem("ivt_pages", JSON.stringify({ [w]: { on: true, look: { order: [], on: [] }, shoppes: {} } })), WHO);
  await page.reload();
  await button(page, "All").click();
  await page.locator("#list .tw").first().click();
  await button(page, "Hide from my page").click();
  await expect(button(page, "Show on my page")).toBeVisible();
  expect((await edits(page)).some((e) => e.hidden)).toBe(true);
});
