// 1.5.7: what a real 2-hour SMH showed (Dec 14, 2026). The run ended ("This vessel is now Evading.")
// before a break, but the clock went on "ending" segments, and with auto-pay on it would have paid
// gunners for them. The booty division didn't end the hunt; leaving the ship did, silently.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative, tickGunner } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1796852243486.log";
const gline = (text: string) => `2026/12/14 15:00:00:000 INFO hn.doLog: ${text}\n`;
const now = (page: Page) => page.evaluate(() => new Date().toTimeString().slice(0, 8));
const chat = async (page: Page, text: string) => append(page, CHAT, `[${await now(page)}] ${text}\n`);
const pays = async (page: Page) => (await calls(page, "game_command")).filter((c: any) => c.command.kind === "pay");

async function huntWithAutoPay(page: Page, left = "0:20") {
  await page.clock.install({ time: new Date(2026, 11, 29, 12, 0, 0) }); // far from the times in the log: near them, the app goes by the log
  await fakeNative(page, { windows: [PENGYBR], clientLogs: [GAME],
    files: { [CHAT]: "[15:00:00] Going aboard the Misty Roach...\n", [GAME]: gline("Entering game gunnery.GunneryObject:1(Pengybr):0.") +
      gline("Popped top of stack into view [fromStack=class com.threerings.yohoho.sea.vessel.client.lq, replaced=class com.threerings.piracy.puzzle.duty.gunnery.GunneryPanel]") },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_mode: "smh" } });
  await page.goto("/");
  await page.clock.runFor(1500);
  await chat(page, "Frothkeel has come aboard.");
  await chat(page, "Ohfrogkeel has come aboard.");
  await page.clock.runFor(1500);
  await page.click('.tabs [data-tab="hunt"]');
  await page.fill("#sync-time", left);
  await page.click("#sync-go");
  await tickGunner(page, "Frothkeel");
  await tickGunner(page, "Ohfrogkeel");
  await page.check("#gunner-auto");
}

test("auto-pay only pays a segment the game confirmed, never one the clock ended by itself", async ({ page }) => {
  await huntWithAutoPay(page);
  // The clock reaches the segment end, but the game hasn't written its line (yet): nothing is typed
  await page.clock.runFor(22_000);
  await expect(page.locator("#paycard-title")).toHaveText("Segment 1 ended");
  await expect(page.locator("#paycard-note")).toContainText("the game hasn't confirmed this segment ended");
  expect(await pays(page)).toHaveLength(0);
  // The game's line comes (it's written a little after the counter reaches 0): now it pays
  await chat(page, "Ye received 4,000 pieces of eight from treasure recently hauled aboard!");
  await page.clock.runFor(2000);
  await expect.poll(async () => (await pays(page)).length).toBe(1);
  expect((await pays(page))[0].command).toEqual({ kind: "pay", pirate: "Frothkeel", amount: 5000 });
});

test("the run ends with \"This vessel is now Evading.\": the hunt is over, saved to History, nothing more is paid", async ({ page }) => {
  await huntWithAutoPay(page, "5:00");
  await page.clock.runFor(60_000);
  await chat(page, "This vessel is now Evading.");
  await page.clock.runFor(1500);
  await expect(page.locator("#hunt-over")).toBeVisible();
  await expect(page.locator("#hunt-over-text")).toContainText("The ship is now Evading. Hunt over: 0 segments.");
  await expect(page.locator("#hunt-seg")).toHaveText("Not synced yet");
  // Where the old version would have "ended" segment 1 and paid for it: nothing happens
  await page.clock.runFor(20 * 60_000);
  expect(await pays(page)).toHaveLength(0);
  await expect(page.locator("#hunt-paycard")).toBeHidden();
});

test("the booty division ends the hunt, puts it in History, and Undo brings it back", async ({ page }) => {
  await huntWithAutoPay(page);
  await page.clock.runFor(22_000);
  await chat(page, "Ye received 4,000 pieces of eight from treasure recently hauled aboard!");
  await page.clock.runFor(3000);
  await expect.poll(async () => (await pays(page)).length).toBe(1);
  await chat(page, "The booty has been divided!");
  await page.clock.runFor(1500);
  await expect(page.locator("#hunt-over-text")).toHaveText("The booty was divided. Hunt over: 1 segment, 4,000 PoE treasure. Saved to History.");
  const history = async () => JSON.parse((await page.evaluate(() => localStorage.getItem("ivt_history:pengybr@emerald"))) ?? "[]");
  expect(await history()).toHaveLength(1);
  // Undo: the hunt is back as it was, and out of History
  await page.click("#hunt-over-undo");
  await expect(page.locator("#hunt-over")).toBeHidden();
  await expect(page.locator("#hunt-log")).toContainText("Segment 1");
  expect(await history()).toHaveLength(0);
});

test("leaving the ship pauses the hunt instead of wiping it; 30 minutes away ends it", async ({ page }) => {
  await huntWithAutoPay(page, "5:00");
  await expect(page.locator("#status-line")).toContainText("Game log: linked");
  await append(page, GAME, gline("Vessel change [ovid=5399611, nvid=-1]"));
  await page.clock.runFor(2000);
  await expect(page.locator("#hunt-seg")).toHaveText("Paused: you left the ship");
  await expect(page.locator("#hunt-over")).toBeHidden();
  await expect(page.locator("#gunner-list")).toContainText("Frothkeel"); // nothing wiped
  // Long past where segment 1 would have ended: nothing ends, nothing is paid
  await page.clock.runFor(10 * 60_000);
  expect(await pays(page)).toHaveLength(0);
  await expect(page.locator("#hunt-paycard")).toBeHidden();
  // 30 minutes away: over
  await page.clock.runFor(21 * 60_000);
  await expect(page.locator("#hunt-over-text")).toContainText("You left the ship 30 minutes ago");
});

test("back aboard after leaving: the hunt carries on and asks for the counter again", async ({ page }) => {
  await huntWithAutoPay(page, "5:00");
  await expect(page.locator("#status-line")).toContainText("Game log: linked");
  await append(page, GAME, gline("Vessel change [ovid=5399611, nvid=-1]"));
  await page.clock.runFor(2000);
  await expect(page.locator("#hunt-seg")).toHaveText("Paused: you left the ship");
  await chat(page, "Going aboard the Misty Roach...");
  await page.clock.runFor(2000);
  await expect(page.locator("#hunt-seg")).toHaveText("Not synced yet");
  await expect(page.locator("#gunner-list")).toContainText("Frothkeel");
});
