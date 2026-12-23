// The game's log wherever it is: standard folder, Steam (plain yohoho.log), or a folder chosen by hand.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const STEAM = "D:\\SteamLibrary\\steamapps\\common\\Puzzle Pirates\\yohoho.log";
const OLDNUM = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1700000000000.log"; // 2023
const CUSTOM = "E:\\Games\\PP";
const head = "2026/12/11 19:00:00:000 INFO hn.doLog: Opened debug log.\n";
const line = (t: string, text: string) => `2026/12/11 ${t}:000 INFO hn.doLog: ${text}\n`;
const base = { windows: [PENGYBR], settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } };

test("Steam's plain yohoho.log is found and is newer than an old numbered log", async ({ page }) => {
  await fakeNative(page, { ...base, files: { [CHAT]: "", [STEAM]: head, [OLDNUM]: head },
    clientLogs: [{ path: OLDNUM, place: "standard", modified: 1700000000000 }, { path: STEAM, place: "Steam" }] });
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#game-log")).toHaveText("yohoho.log (Steam folder)", { timeout: 8000 });
  await append(page, STEAM, line("19:00:10", "Skirmish did start.") + line("19:00:40", "Executing skirmish hands..."));
  await page.click('.tabs [data-tab="damage"]');
  await expect(page.locator("#turn-line")).toContainText("Turn 1", { timeout: 5000 });
});

test("choosing the file by hand: wrong files refused, the folder followed, and back to automatic", async ({ page }) => {
  await page.clock.install();
  const first = `${CUSTOM}\\yohoho_1796900000000.log`, later = `${CUSTOM}\\yohoho_1796990000000.log`;
  await fakeNative(page, { ...base, files: { [CHAT]: "[19:00:00] Hi\n", [first]: head } });
  await page.goto("/");
  await page.clock.runFor(16_000);
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#game-log")).toContainText("Not linked yet (no game log found)");
  // The chat log isn't the game's log
  await page.evaluate((p) => { (window as any).__pick = p; }, CHAT);
  await page.click("#game-log-choose");
  await expect(page.locator("#game-log-msg")).toContainText("isn't the game's own log");
  await expect(page.locator("#game-log-msg")).toContainText("Browse local files");
  // The real one
  await page.evaluate((p) => { (window as any).__pick = p; }, first);
  await page.click("#game-log-choose");
  await expect(page.locator("#game-log")).toHaveText("yohoho_1796900000000.log (your chosen folder)");
  await expect(page.locator("#game-log-msg")).toContainText("keeps watching that folder");
  // The game restarts: a newer log appears in that folder, and is followed
  await page.evaluate(([p, t]) => { (window as any).__files[p] = t; }, [later, head]);
  await page.clock.runFor(62_000);
  await expect(page.locator("#game-log")).toHaveText("yohoho_1796990000000.log (your chosen folder)");
  // Back to automatic
  await expect(page.locator("#game-log-auto")).toBeVisible();
  await page.click("#game-log-auto");
  await expect(page.locator("#game-log-auto-wrap")).toBeHidden();
  await expect(page.locator("#game-log")).toContainText("Not linked yet");
});

test("Find again searches straight away", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { ...base, files: { [CHAT]: "", [STEAM]: head } });
  await page.goto("/");
  await page.clock.runFor(16_000);
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#game-log")).toContainText("Not linked yet");
  // The game starts now; without waiting for the next automatic check:
  await page.evaluate((p) => { (window as any).__extraClientLogs = [{ path: p, place: "Steam" }]; }, STEAM);
  await page.click("#game-log-find");
  await expect(page.locator("#game-log")).toHaveText("yohoho.log (Steam folder)");
  await expect(page.locator("#game-log-msg")).toHaveText("Found.");
});

test("yohoho-o.log, the session before this one, is never used", async ({ page }) => {
  const now = `${CUSTOM}\\yohoho_1796900000000.log`, previous = `${CUSTOM}\\yohoho-o.log`;
  // Only the previous session has a duty puzzle naming the pirate: it used to win over the new log
  await fakeNative(page, { ...base, files: { [CHAT]: "", [now]: head, [previous]: head + line("19:00:10", "Entering game gunnery.GunneryObject:7(Pengybr):0.") },
    clientLogs: [now, { path: previous, modified: 1796800000000 }] });
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#game-log")).toHaveText("yohoho_1796900000000.log (standard folder)", { timeout: 8000 });
  // Picked by hand: the folder is remembered, this session's log is used, and it says why
  await page.evaluate((p) => { (window as any).__pick = p; }, previous);
  await page.click("#game-log-choose");
  await expect(page.locator("#game-log-msg")).toContainText("yohoho-o.log is from the last time you played");
  await expect(page.locator("#game-log")).toHaveText("yohoho_1796900000000.log (your chosen folder)");
});
