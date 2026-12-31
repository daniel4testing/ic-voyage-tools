// Finding the game's own log (yohoho_<session start>.log) reliably: Windows' file dates can be
// stale and the game can go quiet for an hour, so the session number in the name decides.
import { expect, test } from "@playwright/test";
import { PENGYBR, TANGBARREL, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const DIR = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\";
const OLD = `${DIR}yohoho_1796800000000.log`, NOW = `${DIR}yohoho_1796852243486.log`, OTHER = `${DIR}yohoho_1796860000000.log`;
const quiet = "2026/12/09 18:37:23:501 INFO hn.doLog: Opened debug log.\n";
const line = (t: string, text: string) => `2026/12/09 ${t}:000 INFO hn.doLog: ${text}\n`;
const base = { files: { [CHAT]: "", [OLD]: quiet, [NOW]: quiet, [OTHER]: quiet }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT, "tangbarrel@emerald": CHAT }), ivt_checklist_hidden: "1" } };

test("one game open: links the newest session's log even with stale dates and a quiet game", async ({ page }) => {
  await fakeNative(page, { ...base, windows: [PENGYBR], clientLogs: [OLD, NOW] });
  await page.addInitScript(() => { (window as any).__staleDates = true; });
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#status-line")).toContainText("Game log: linked", { timeout: 8000 });
  // And it really is the newest one: a battle written there shows up
  await append(page, NOW, line("19:00:00", "Skirmish did start.") + line("19:00:30", "Executing skirmish hands..."));
  await page.click('.tabs [data-tab="damage"]');
  await expect(page.locator("#turn-line")).toContainText("Turn 1", { timeout: 5000 });
});

test("two games open: waits for a duty puzzle naming the pirate, then links that log", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { ...base, windows: [PENGYBR, TANGBARREL], clientLogs: [NOW, OTHER] });
  await page.goto("/");
  await page.clock.runFor(17_000);
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#status-line")).toContainText("do a duty puzzle so the app can tell your games apart");
  // Pengybr gunning shows up in the OLDER of the two logs: that's Pengybr's
  await append(page, NOW, line("19:05:00", "Entering game gunnery.GunneryObject:7(Pengybr):0."));
  await page.clock.runFor(16_000);
  await expect(page.locator("#status-line")).toContainText("Game log:");
  await expect(page.locator("#status-line")).not.toContainText("not linked");
  const linked = await page.evaluate(() => (window as any).__calls.filter(([c]: [string]) => c === "read_log").map(([, a]: [string, any]) => a.path).at(-1));
  expect(linked).toBe(NOW);
});

test("the game restarts: the app moves to the new session's log by itself", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { ...base, windows: [PENGYBR], clientLogs: [OLD] });
  await page.goto("/");
  await page.clock.runFor(17_000);
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#status-line")).toContainText("Game log: linked");
  // A new game session starts (a newer yohoho file appears); a battle is logged there
  await page.evaluate((p) => { (window as any).__extraClientLogs = [p]; }, NOW);
  await page.clock.runFor(62_000);
  await append(page, NOW, line("19:00:00", "Skirmish did start.") + line("19:00:30", "Executing skirmish hands..."));
  await page.clock.runFor(2_000);
  await page.click('.tabs [data-tab="damage"]');
  await expect(page.locator("#turn-line")).toContainText("Turn 1");
});
