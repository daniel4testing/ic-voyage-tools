// 1.8: the game's mute list: into a blocklist, to a file, from a file, and /mute on the new PC.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, calls, fakeNative, type FakeList } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const base = { windows: [PENGYBR], files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } };
const HERE = [{ ocean: "Cerulean", pirates: ["Tidewalker"] }, { ocean: "Emerald", pirates: ["Grimwake", "Lonelyone", "Saltbeard"] }];
const set = (page: Page, what: Record<string, unknown>) => page.evaluate((w) => Object.assign(window, w), what);
const myList = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_mylist") ?? "{}").entries ?? []);

async function start(page: Page, world: Parameters<typeof fakeNative>[1], globals: Record<string, unknown>) {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await set(page, globals);
  await page.click("#mute-panel-btn");
}

test("from the game: nothing is read until asked, then add to My list and save a file", async ({ page }) => {
  await start(page, { ...base, blocklist: [{ pirate: "Saltbeard", ocean: "Emerald", reason: "Left mid-pillage" }] }, { __muteLists: HERE, __saveAs: "Puzzle Pirates mute list.json" });
  expect(await calls(page, "read_mute_lists")).toHaveLength(0);
  await page.click("#mu-read");
  await expect(page.locator("#mu-which")).toHaveValue("1"); // the ocean being played
  await expect(page.locator("#mu-names li")).toHaveCount(3);
  await expect(page.locator("#mu-names li", { hasText: "Saltbeard" })).toContainText("on the list");
  await expect(page.locator("#mu-mute-box")).toBeHidden(); // they're muted here already
  await expect(page.locator("#mu-add")).toHaveText("Add 2 pirates to My list");
  await page.locator("#mu-names label", { hasText: "Grimwake" }).click();
  await expect(page.locator("#mu-add")).toHaveText("Add 1 pirate to My list");
  await page.click("#mu-add");
  await expect(page.locator("#mu-msg")).toHaveText("1 pirate added to My list.");
  const list = await myList(page);
  expect(list.map((e: any) => [e.pirate, e.ocean, e.reason])).toEqual([["Lonelyone", "Emerald", "On my mute list in the game"], ["Saltbeard", "Emerald", "Left mid-pillage"]]);
  await expect(page.locator("#mu-add")).toHaveText("All on the list already");

  await page.click("#mu-save");
  await expect(page.locator("#mu-msg")).toContainText('Saved as "Puzzle Pirates mute list.json"');
  expect(await calls(page, "save_mute_file")).toEqual([{ lists: [{ ocean: "Cerulean", pirates: ["Tidewalker"] }, { ocean: "Emerald", pirates: ["Lonelyone", "Saltbeard"] }] }]);
  expect(await calls(page, "game_command")).toHaveLength(0);
});

test("no mute list, and a cancelled file", async ({ page }) => {
  await start(page, base, {});
  await page.click("#mu-read");
  await expect(page.locator("#mu-msg")).toContainText("No mute list found");
  await page.click("#mu-open");
  await expect(page.locator("#mu-msg")).toHaveText("");
  await expect(page.locator("#mu-found")).toBeHidden();
});

test("auto-plank on: says anyone added gets planked", async ({ page }) => {
  await start(page, { ...base, settings: { ...base.settings, ivt_autoplank: "on" } }, { __muteLists: HERE });
  await page.click("#mu-read");
  await expect(page.locator("#mu-add-note")).toContainText("Auto-plank is on");
});

test("a shared list fills up one pirate at a time", async ({ page }) => {
  const crew: FakeList = { id: "L1", name: "Crew list", owner: "Tange", role: "editor", showReasons: true, invite: "https://lists.example/l/x", joined: true, version: 1, entries: [], members: [] };
  await start(page, { ...base, signedIn: true, sharedLists: [crew] }, { __muteLists: HERE });
  await page.click("#mu-read");
  await page.selectOption("#mu-target", { label: "Crew list" });
  await expect(page.locator("#mu-add-note")).toContainText("This list is shared");
  await page.fill("#mu-reason", "Spams the crew");
  await page.click("#mu-add");
  await expect(page.locator("#mu-msg")).toHaveText("3 pirates added to Crew list.");
  const sent = await page.evaluate(() => (window as any).__changes);
  expect(sent.map((c: any) => [c.action, c.pirate, c.ocean, c.reason])).toEqual(["Grimwake", "Lonelyone", "Saltbeard"].map((p) => ["add", p, "Emerald", "Spams the crew"]));
  await expect(page.locator("#mu-add")).toHaveText("All on the list already");
  expect(await myList(page)).toHaveLength(0);
});

test("on the new PC: /mute for each pirate in the file, on this ocean only", async ({ page }) => {
  await start(page, base, { __muteFile: [HERE[0], { ocean: "Emerald", pirates: ["Grimwake", "Pengybr", "Saltbeard"] }] });
  await page.click("#mu-open");
  await expect(page.locator("#mu-save-box")).toBeHidden();
  await expect(page.locator("#mu-mute")).toHaveText("Mute 2 pirates in the game"); // not yourself
  await page.selectOption("#mu-which", "0");
  await expect(page.locator("#mu-mute")).toBeDisabled();
  await expect(page.locator("#mu-mute-note")).toContainText("Log in there");
  await page.selectOption("#mu-which", "1");
  await page.click("#mu-mute");
  await expect(page.locator("#mu-stop")).toBeVisible();
  await expect(page.locator("#mu-msg")).toContainText("Done: /mute was typed for 2 pirates", { timeout: 15_000 });
  expect(await calls(page, "game_command")).toEqual(["Grimwake", "Saltbeard"].map((pirate) => ({ command: { kind: "mute", pirate }, bringToFront: false, pirate: "Pengybr" })));
  await expect(page.locator("#mu-names li", { hasText: "Grimwake" })).toContainText("muted");
  await expect(page.locator("#mu-mute")).toHaveText("All muted");
});

test("Stop ends it, and Mute carries on with the rest", async ({ page }) => {
  await start(page, base, { __muteFile: [HERE[1]] });
  await page.click("#mu-open");
  await page.click("#mu-mute");
  await expect(page.locator("#mu-msg")).toContainText("1 of 3", { timeout: 10_000 });
  await page.click("#mu-stop");
  await expect(page.locator("#mu-msg")).toContainText("Press Mute again to carry on");
  await expect(page.locator("#mu-mute")).toHaveText(/Mute [12] pirates? in the game/);
  await page.click("#mu-mute");
  await expect(page.locator("#mu-mute")).toHaveText("All muted", { timeout: 15_000 });
  expect((await calls(page, "game_command")).map((c: any) => c.command.pirate)).toEqual(["Grimwake", "Lonelyone", "Saltbeard"]);
});

test("nothing spills at 280 px", async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 1000 });
  await start(page, base, { __muteFile: [{ ocean: "Emerald", pirates: ["Averyveryverylongpiratename-East", "Saltbeard"] }] });
  await page.click("#mu-open");
  await expect(page.locator("#mu-mute")).toBeVisible();
  expect(await page.evaluate(() => [...document.querySelectorAll("#mute-panel *, #lists *")].filter((e) => e.getBoundingClientRect().right > 280.5).map((e) => e.id || e.tagName))).toEqual([]);
});
