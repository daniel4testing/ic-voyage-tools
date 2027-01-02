// Stepping off the ship for a minute no longer wipes the Crew tab (1.5.9).
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1796852243486.log";
const gline = (text: string) => `2026/12/14 20:00:00:000 INFO hn.doLog: ${text}\n`;
const world = { windows: [PENGYBR], clientLogs: [GAME],
  files: { [CHAT]: "[20:00:00] Going aboard the Misty Roach...\n[20:00:05] Frothkeel has come aboard.\n[20:00:06] Ohfrogkeel has come aboard.\n",
    [GAME]: gline("Popped top of stack into view [fromStack=class com.threerings.yohoho.sea.vessel.client.lq, replaced=class com.threerings.piracy.puzzle.duty.gunnery.GunneryPanel]") },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_mode: "smh" } };

test("leave the ship and come back: the crew list is still there", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.click('.tabs [data-tab="crew"]');
  await expect(page.locator("#crew-rows")).toContainText("Frothkeel");
  await expect(page.locator("#status-line")).toContainText("Game log:");
  await append(page, GAME, gline("Vessel change [ovid=5399611, nvid=-1]"));
  await expect(page.locator("#crew-summary")).toContainText("You're off the ship. This list for the Misty Roach is kept");
  await expect(page.locator("#crew-rows")).toContainText("Frothkeel");
  await append(page, CHAT, "[20:01:00] Going aboard the Misty Roach...\n");
  await expect(page.locator("#crew-summary")).toContainText("2 aboard on the Misty Roach");
  await expect(page.locator("#crew-rows")).toContainText("Ohfrogkeel");
});

test("another ship starts a fresh list", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.click('.tabs [data-tab="crew"]');
  await expect(page.locator("#crew-rows")).toContainText("Frothkeel");
  await append(page, CHAT, "[20:01:00] Going aboard the Lunar Mummichog...\n");
  await expect(page.locator("#crew-rows")).not.toContainText("Frothkeel");
});
