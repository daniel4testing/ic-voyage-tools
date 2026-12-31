// The details of finished runs (1.8) go into a database on this PC, beside the History totals.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = { windows: [PENGYBR], files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } };
const runs = (page: Page) => page.evaluate(() => new Promise<any[]>((resolve, reject) => {
  const r = indexedDB.open("barnacle-history", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("runs", { keyPath: "id" }).createIndex("who", "who");
  r.onerror = () => reject(r.error);
  r.onsuccess = () => { const g = r.result.transaction("runs").objectStore("runs").getAll(); g.onsuccess = () => { r.result.close(); resolve(g.result); }; };
}));
const PILLAGE = "[21:01:00] This vessel is now Pillaging.\n[21:02:00] You intercepted the Sloop 'Grim Eel'!\n"
  + "[21:05:00] The victors plundered 9,000 pieces of eight from the defeated vessel.\n[21:05:00] Ye received 659 pieces of eight as your initial cut of the booty!\n";

test("a divided pillage is saved with your cuts and who ran it; lines that come later are added; Clear history erases it", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, `${PILLAGE}[21:20:00] Tangbarrel is dividing the booty.\n[21:20:10] The booty has been divided!\n`);
  await expect.poll(async () => (await runs(page)).length).toBe(1);
  await append(page, CHAT, "[21:20:10] You received 700 pieces of eight as your cut of the booty!\n");
  await expect.poll(async () => (await runs(page))[0]?.share).toBe(700);
  expect((await runs(page))[0]).toMatchObject({ kind: "pillage", who: "pengybr@emerald", vessel: "Hot Carp", runBy: "Tangbarrel", battles: [{ ship: "Sloop", cut: 659 }] });

  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#view-history");
  await page.click("#history-clear");
  await expect.poll(async () => (await runs(page)).length).toBe(0);
});

test("the main history still works when the database doesn't", async ({ page }) => {
  await page.addInitScript(() => { IDBFactory.prototype.open = () => { throw new Error("no database"); }; });
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, `${PILLAGE}[21:20:00] Tangbarrel is dividing the booty.\n[21:20:10] The booty has been divided!\n`);
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#view-history");
  await expect(page.locator("#history-list li")).toHaveCount(1);
});

test("Undo on a finished hunt takes its details out too", async ({ page }) => {
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_mode: "smh" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="hunt"]');
  await page.fill("#sync-time", "0:01");
  await page.click("#sync-go");
  const now = await page.evaluate(() => new Date().toTimeString().slice(0, 8));
  await append(page, CHAT, `[${now}] The mercenaries have taken 2 Sunken box as their share last round.\n`);
  await expect(page.locator("#hunt-phase")).not.toContainText("Not", { timeout: 5000 });
  await page.waitForTimeout(2500);
  await page.click("#hunt-end");
  await expect.poll(async () => (await runs(page)).map((r) => r.kind)).toEqual(["atlantis"]);
  await page.click("#hunt-over-undo");
  await expect.poll(async () => (await runs(page)).length).toBe(0);
});
