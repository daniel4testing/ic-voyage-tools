// 1.5.10: auto-pay watched live (Dec 14 2026). It typed over the officer's own typing ("Unknown command
// '/shout/pay'"), typed a /pay for a gunner just paid by hand, and a lost command held the rest for a minute.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative, tickGunner } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1796852243486.log";
const gline = (text: string) => `2026/12/14 21:00:00:000 INFO hn.doLog: ${text}\n`;
const now = (page: Page) => page.evaluate(() => new Date().toTimeString().slice(0, 8));
const chat = async (page: Page, text: string) => append(page, CHAT, `[${await now(page)}] ${text}\n`);
const pays = async (page: Page) => (await calls(page, "game_command")).filter((c: any) => c.command.kind === "pay").map((c: any) => c.command.pirate);
const idle = (page: Page, s: number) => page.evaluate((v) => { (window as any).__idle = v; }, s);

async function hunt(page: Page) {
  await page.clock.install();
  await fakeNative(page, { windows: [PENGYBR], clientLogs: [GAME],
    files: { [CHAT]: "[21:00:00] Going aboard the Misty Roach...\n", [GAME]: gline("Entering game gunnery.GunneryObject:1(Pengybr):0.") +
      gline("Popped top of stack into view [fromStack=class com.threerings.yohoho.sea.vessel.client.lq, replaced=class com.threerings.piracy.puzzle.duty.gunnery.GunneryPanel]") },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_mode: "smh" } });
  await page.goto("/");
  await page.clock.runFor(1500);
  for (const p of ["Basketkeel", "Bobbinkeel", "Hacksawkeel"]) await chat(page, `${p} has come aboard.`);
  await page.clock.runFor(1500);
  await page.click('.tabs [data-tab="hunt"]');
  await page.fill("#sync-time", "0:20");
  await page.click("#sync-go");
  for (const p of ["Basketkeel", "Bobbinkeel", "Hacksawkeel"]) await tickGunner(page, p);
  await page.check("#gunner-auto");
}
/** The segment ends and the game confirms it. */
async function segmentEnds(page: Page) {
  await page.clock.runFor(21_000);
  await chat(page, "Ye received 1,412 pieces of eight from treasure recently hauled aboard!");
  await page.clock.runFor(1500);
}
const success = (page: Page, p: string) => chat(page, `Success: 5,000 pieces of eight sent to ${p}.`);

test("a gunner paid by hand meanwhile is not paid again", async ({ page }) => {
  await hunt(page);
  await segmentEnds(page);
  await expect.poll(() => pays(page)).toEqual(["Basketkeel"]);
  await success(page, "Bobbinkeel"); // the officer paid Bobbinkeel by hand while the app waited on Basketkeel
  await page.clock.runFor(1500);
  await success(page, "Basketkeel");
  await page.clock.runFor(1500);
  await expect.poll(() => pays(page)).toEqual(["Basketkeel", "Hacksawkeel"]); // Bobbinkeel skipped
  await success(page, "Hacksawkeel");
  await page.clock.runFor(2000);
  await expect(page.locator("#hunt-log")).toContainText("Segment 1: paid Basketkeel, Bobbinkeel, Hacksawkeel 5,000 each");
  await expect(page.locator("#hunt-paycard")).toBeHidden();
});

test("nothing is typed while the officer is typing; it goes once they stop", async ({ page }) => {
  await hunt(page);
  await idle(page, 0); // typing a /shout
  await segmentEnds(page);
  await page.clock.runFor(5000);
  expect(await pays(page)).toEqual([]);
  await idle(page, 3); // stopped typing
  await page.clock.runFor(1500);
  await expect.poll(() => pays(page)).toEqual(["Basketkeel"]);
});

test("a /pay the game couldn't read (mixed with something typed) is typed again, once", async ({ page }) => {
  await hunt(page);
  await segmentEnds(page);
  await expect.poll(() => pays(page)).toEqual(["Basketkeel"]);
  await chat(page, "Unknown command '/shout/pay'.");
  await page.clock.runFor(1500);
  await expect.poll(() => pays(page)).toEqual(["Basketkeel", "Basketkeel"]);
  await success(page, "Basketkeel");
  await page.clock.runFor(1500);
  await expect.poll(() => pays(page)).toEqual(["Basketkeel", "Basketkeel", "Bobbinkeel"]);
});

test("no answer and nobody clicking: it stops after 15 s instead of a minute; Pay finishes only the unpaid", async ({ page }) => {
  await hunt(page);
  await segmentEnds(page);
  await expect.poll(() => pays(page)).toEqual(["Basketkeel"]);
  await success(page, "Basketkeel");
  await page.clock.runFor(1500);
  await expect.poll(() => pays(page)).toEqual(["Basketkeel", "Bobbinkeel"]);
  await idle(page, 30); // the "Are ye sure?" box is waiting and nobody clicks
  await page.clock.runFor(16_000);
  await expect(page.locator("#paycard-status")).toContainText("Stopped:");
  expect(await pays(page)).toEqual(["Basketkeel", "Bobbinkeel"]); // Hacksawkeel not typed into the waiting box
  await expect(page.locator("#paycard-who")).toHaveText("Pay Bobbinkeel, Hacksawkeel 5,000 each (10,000 PoE).");
  // Back at the keyboard: Pay pays only those two
  await idle(page, 5);
  await page.click("#paycard-pay");
  await expect.poll(() => pays(page)).toEqual(["Basketkeel", "Bobbinkeel", "Bobbinkeel"]);
});
