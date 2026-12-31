// Features that use the game's own client log (yohoho_*.log): battle turns, holding automatic
// actions while you're in a puzzle, and knowing when you've left the ship.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1796852243486.log";
const line = (time: string, text: string) => `2026/12/10 ${time}:000 INFO hn.doLog: ${text}\n`;
const base = {
  windows: [PENGYBR],
  signedIn: true,
  clientLogs: [GAME],
  files: {
    [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n",
    [GAME]: line("18:00:00", "Entering game gunnery.GunneryObject:1(Pengybr):0.") +
      line("18:01:00", "Popped top of stack into view [fromStack=class com.threerings.yohoho.sea.vessel.client.lq, replaced=class com.threerings.piracy.puzzle.duty.gunnery.GunneryPanel]"),
  },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_post: "auto",
    "ivt_damage:pengybr@emerald": JSON.stringify({ ourShip: "war-frigate", enemyShip: "war-frigate", enemyName: null, events: [] }) },
};

test("battle turns: the counter shows the turn, nudges after it resolves, and posts once per turn", async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 800 });
  await fakeNative(page, base);
  await page.goto("/");
  await page.click("[data-tab=damage]");
  await expect(page.locator("#status-line")).toContainText("Game log: linked");
  await append(page, GAME, line("18:42:44", "Skirmish did start."));
  await append(page, GAME, line("18:43:26", "Executing skirmish hands..."));
  await expect(page.locator("#turn-line")).toHaveText("Turn 1 playing out…");
  await page.locator("#card-them .act").nth(1).click(); // two shots on the enemy
  await append(page, GAME, line("18:43:34", "Hand execution finished."));
  await expect(page.locator("#turn-line")).toHaveText("Turn 1 done: add this turn's hits.");
  await expect.poll(async () => (await calls(page, "game_command")).length, { timeout: 5000 }).toBe(1);
  const posted = (await calls(page, "game_command"))[0].command.text as string;
  expect(posted).toMatch(/^Turn 1 Damage - /);

  // A second turn with nothing new entered: no repeat post.
  await append(page, GAME, line("18:44:02", "Executing skirmish hands...") + line("18:44:14", "Hand execution finished."));
  await expect(page.locator("#turn-line")).toHaveText("Turn 2 done: add this turn's hits.");
  await page.waitForTimeout(2500);
  expect((await calls(page, "game_command")).length).toBe(1);
  // Entering a hit clears the nudge.
  await page.locator("#card-us .act").first().click();
  await expect(page.locator("#turn-line")).toHaveText("Turn 3");
});

test("auto-plank waits while you're in a puzzle, then planks when you finish", async ({ page }) => {
  await fakeNative(page, { ...base, blocklist: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Stole" }],
    settings: { ...base.settings, ivt_autoplank: "on" } });
  await page.goto("/");
  await expect(page.locator("#status-line")).toContainText("Game log: linked");
  await append(page, GAME, line("19:05:00", "Entering game navi.NaviObject:2(Pengybr):0."));
  await page.click("[data-tab=settings]");
  await expect(page.locator("#status-line")).toContainText("in a puzzle");
  await append(page, CHAT, "[19:06:00] Grimbilge has come aboard.\n");
  await page.click("[data-tab=warnings]");
  await expect(page.locator("#alerts li").first()).toContainText("Waiting until you finish your puzzle");
  await page.waitForTimeout(1500);
  expect((await calls(page, "game_command")).filter((c: any) => c.command.kind === "plank")).toHaveLength(0);
  await append(page, GAME, line("19:09:00", "Popped top of stack into view [fromStack=class com.threerings.yohoho.sea.vessel.client.lq, replaced=class com.threerings.piracy.puzzle.duty.navi.NaviPanel]"));
  await expect.poll(async () => (await calls(page, "game_command")).filter((c: any) => c.command.kind === "plank").length).toBe(1);
});

test("Plank now works straight away even while you're in a puzzle", async ({ page }) => {
  await fakeNative(page, { ...base, blocklist: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Stole" }],
    settings: { ...base.settings, ivt_autoplank: "on" } });
  await page.goto("/");
  await expect(page.locator("#status-line")).toContainText("Game log: linked");
  await append(page, GAME, line("19:05:00", "Entering game navi.NaviObject:2(Pengybr):0."));
  await page.click("[data-tab=settings]");
  await expect(page.locator("#status-line")).toContainText("in a puzzle");
  await page.click("[data-tab=warnings]");
  await append(page, CHAT, "[19:06:00] Grimbilge has come aboard.\n");
  await expect(page.locator("#alerts li").first()).toContainText("Waiting until you finish your puzzle");
  await page.locator("#alerts li").first().getByRole("button", { name: "Plank now" }).click();
  await expect.poll(async () => (await calls(page, "game_command")).filter((c: any) => c.command.kind === "plank").length).toBe(1);
  // The puzzle ends: the held automatic plank was cancelled by the manual one, so no second plank.
  await append(page, GAME, line("19:09:00", "Popped top of stack into view [fromStack=class com.threerings.yohoho.sea.vessel.client.lq, replaced=class com.threerings.piracy.puzzle.duty.navi.NaviPanel]"));
  await page.waitForTimeout(2000);
  expect((await calls(page, "game_command")).filter((c: any) => c.command.kind === "plank")).toHaveLength(1);
});

test("leaving the ship is noticed from the client log", async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 800 });
  await fakeNative(page, base);
  await page.goto("/");
  await page.click("[data-tab=damage]");
  await expect(page.locator("#card-us .vessel")).toContainText("Hot Carp");
  await expect(page.locator("#status-line")).toContainText("Game log: linked");
  await append(page, GAME, line("19:30:00", "Vessel change [ovid=5399611, nvid=-1]"));
  await expect(page.locator("#card-us .vessel")).toContainText("Not aboard a vessel");
});

test("automatic damage posts never repeat: once per turn, also after waiting for a puzzle", async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 800 });
  await fakeNative(page, base);
  await page.goto("/");
  await page.click("[data-tab=damage]");
  await expect(page.locator("#status-line")).toContainText("Game log: linked");
  await append(page, GAME, line("18:42:44", "Skirmish did start.") + line("18:43:00", "Entering game navi.NaviObject:3(Pengybr):0."));
  await page.locator("#card-them .act").first().click();
  await append(page, GAME, line("18:43:26", "Executing skirmish hands...") + line("18:43:34", "Hand execution finished."));
  await page.waitForTimeout(3000);
  expect(await calls(page, "game_command")).toHaveLength(0); // held: you're navigating
  await append(page, GAME, line("18:44:00", "Popped top of stack into view [fromStack=class com.threerings.yohoho.sea.vessel.client.lq, replaced=class com.threerings.piracy.puzzle.duty.navi.NaviPanel]"));
  await expect.poll(async () => (await calls(page, "game_command")).length).toBe(1);
  await page.waitForTimeout(3000);
  expect(await calls(page, "game_command")).toHaveLength(1);
});

test("1.7: boarding fills in Our ship from the game log, skips kraken boats, and remembers the vessel id", async ({ page }) => {
  await fakeNative(page, base);
  await page.goto("/");
  await expect(page.locator("#status-line")).toContainText("Game log: linked");
  const ourShip = () => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_damage:pengybr@emerald") ?? "{}").ourShip);
  expect(await ourShip()).toBe("war-frigate");
  await append(page, GAME, line("19:10:00", "Vessel change [ovid=-1, nvid=6713577]") +
    line("19:10:01", "Got vessel object [vobj=Imperial Barnacle (6713577, Midnight Aurora, smsloop_rogue)]"));
  await expect.poll(ourShip).toBe("sloop");
  // A kraken boat doesn't change it
  await append(page, GAME, line("19:20:00", "Vessel change [ovid=6713577, nvid=9000001]") +
    line("19:20:01", "Got vessel object [vobj=Pengybr (9000001, Midnight Aurora, harpoonboat)]"));
  await page.waitForTimeout(800);
  expect(await ourShip()).toBe("sloop");
  // Off the ship, then onto a grand frigate
  await append(page, GAME, line("19:30:00", "Vessel change [ovid=9000001, nvid=-1]") +
    line("19:31:00", "Vessel change [ovid=-1, nvid=6131310]") +
    line("19:31:01", "Got vessel object [vobj=Generous Eel (6131310, Midnight Aurora, grandfrig)]"));
  await expect.poll(ourShip).toBe("grand-frigate");
  const ids = await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_vessel_ids") ?? "{}"));
  expect(ids).toMatchObject({ 6713577: "sloop", 6131310: "grand-frigate" });
});

test("1.7: opened long after boarding (no boarding line left), the type remembered for that vessel id is used", async ({ page }) => {
  await fakeNative(page, { ...base,
    files: { ...base.files, [GAME]: base.files[GAME] + line("18:30:00", "Vessel change [ovid=-1, nvid=6713577]") },
    settings: { ...base.settings, ivt_vessel_ids: JSON.stringify({ 6713577: "sloop" }) } });
  await page.goto("/");
  await expect(page.locator("#status-line")).toContainText("Game log: linked");
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_damage:pengybr@emerald") ?? "{}").ourShip)).toBe("sloop");
});
