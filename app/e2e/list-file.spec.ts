// 1.8: a blocklist to a file and back on another PC, and /mute for the pirates on it.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, calls, fakeNative, type FakeList } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const base = { windows: [PENGYBR], files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } };
const FAR = 4_000_000_000_000;
const e = (pirate: string, ocean = "Emerald", reason = "Steals", more = {}) => ({ pirate, ocean, reason, ...more });
const myList = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_mylist") ?? "{}").entries ?? []);

async function start(page: Page, world: Parameters<typeof fakeNative>[1], globals: Record<string, unknown> = {}) {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.evaluate((w) => Object.assign(window, w), globals);
  await page.click("#mute-panel-btn");
}

test("save a blocklist: everyone ticked on every ocean, with reasons and end dates, without ended ones", async ({ page }) => {
  const entries = [e("Abe", "Cerulean"), e("Grimbilge", "Emerald", "Left early", { expiresAt: FAR }), e("Oldhand", "Emerald", "x", { expiresAt: 1000 }), e("Saltbilge")];
  await start(page, { ...base, settings: { ...base.settings, ivt_mylist: JSON.stringify({ name: "My list", sharedId: null, entries: entries.map((x) => ({ ...x, by: "Tangbarrel", addedAt: 0 })) }) } }, { __saveAs: "Barnacle blocklist.json" });
  await expect(page.locator("#mu-ocean")).toHaveValue("Emerald"); // the ocean being played
  await expect(page.locator("#mu-names li")).toHaveCount(2);
  await expect(page.locator("#mu-add-box")).toBeHidden();
  await page.locator("#mu-names label", { hasText: "Saltbilge" }).click();
  await page.click("#mu-save");
  await expect(page.locator("#mu-msg")).toContainText('Saved as "Barnacle blocklist.json"');
  expect(await calls(page, "save_list_file")).toEqual([{ entries: [e("Abe", "Cerulean"), e("Grimbilge", "Emerald", "Left early", { expiresAt: FAR })] }]);
});

test("an empty list, and a cancelled file", async ({ page }) => {
  await start(page, base);
  await expect(page.locator("#mu-empty")).toBeVisible();
  await page.click("#mu-open");
  await expect(page.locator("#mu-msg")).toHaveText("");
  await expect(page.locator("#mu-found")).toBeHidden();
});

test("add a file to My list: those already on it stay as they are", async ({ page }) => {
  await start(page, { ...base, blocklist: [{ pirate: "Saltbilge", ocean: "Emerald", reason: "Left mid-pillage" }], settings: { ...base.settings, ivt_autoplank: "on" } },
    { __listFile: [e("Abe", "Cerulean"), { pirate: "Grimbilge", ocean: "Emerald", expiresAt: FAR }, e("Saltbilge")] });
  await page.click("#mu-open");
  await expect(page.locator("#mu-from")).toHaveValue("file");
  await expect(page.locator("#mu-save-box")).toBeHidden();
  await expect(page.locator("#mu-names li", { hasText: "Saltbilge" })).toContainText("on the list");
  await expect(page.locator("#mu-add-note")).toContainText("Auto-plank is on");
  await expect(page.locator("#mu-add")).toHaveText("Add 2 pirates to My list");
  await page.click("#mu-add");
  await expect(page.locator("#mu-msg")).toHaveText("2 pirates added to My list.");
  expect((await myList(page)).map((x: any) => [x.pirate, x.ocean, x.reason, x.expiresAt ?? null])).toEqual([
    ["Abe", "Cerulean", "Steals", null], ["Grimbilge", "Emerald", "From a saved blocklist", FAR], ["Saltbilge", "Emerald", "Left mid-pillage", null]]);
  await expect(page.locator("#mu-add")).toHaveText("All on the list already");
  expect(await calls(page, "game_command")).toHaveLength(0);
});

test("a shared list fills up one pirate at a time", async ({ page }) => {
  const crew: FakeList = { id: "L1", name: "Crew list", owner: "Tangbarrel", role: "editor", showReasons: true, invite: "https://lists.example/l/x", joined: true, version: 1, entries: [], members: [] };
  await start(page, { ...base, signedIn: true, sharedLists: [crew] }, { __listFile: [e("Grimbilge"), e("Lonelykeel", "Emerald", "Spam"), e("Saltbilge")] });
  await page.click("#mu-open");
  await page.selectOption("#mu-target", { label: "Crew list" });
  await expect(page.locator("#mu-add-note")).toContainText("This list is shared");
  await page.click("#mu-add");
  await expect(page.locator("#mu-msg")).toHaveText("3 pirates added to Crew list.");
  const sent = await page.evaluate(() => (window as any).__changes);
  expect(sent.map((c: any) => [c.action, c.pirate, c.ocean, c.reason, c.days])).toEqual([["add", "Grimbilge", "Emerald", "Steals", null], ["add", "Lonelykeel", "Emerald", "Spam", null], ["add", "Saltbilge", "Emerald", "Steals", null]]);
  await expect(page.locator("#mu-add")).toHaveText("All on the list already");
  expect(await myList(page)).toHaveLength(0);
});

test("/mute for each pirate on the list, on this ocean only and never yourself", async ({ page }) => {
  await start(page, { ...base, blocklist: [e("Abe", "Cerulean"), e("Grimbilge"), e("Pengybr"), e("Saltbilge")] });
  await expect(page.locator("#mu-mute")).toHaveText("Mute 2 pirates on Emerald");
  await page.selectOption("#mu-ocean", "Cerulean");
  await expect(page.locator("#mu-mute")).toBeDisabled();
  await expect(page.locator("#mu-mute-note")).toContainText("Log in there");
  await page.selectOption("#mu-ocean", "Emerald");
  await page.click("#mu-mute");
  await expect(page.locator("#mu-stop")).toBeVisible();
  await expect(page.locator("#mu-msg")).toContainText("Done: /mute was typed for 2 pirates", { timeout: 15_000 });
  expect(await calls(page, "game_command")).toEqual(["Grimbilge", "Saltbilge"].map((pirate) => ({ command: { kind: "mute", pirate }, bringToFront: false, pirate: "Pengybr" })));
  await expect(page.locator("#mu-names li", { hasText: "Grimbilge" })).toContainText("muted");
});

test("Stop ends it, and Mute carries on with the rest", async ({ page }) => {
  await start(page, base, { __listFile: [e("Grimbilge"), e("Lonelykeel"), e("Saltbilge")] });
  await page.click("#mu-open");
  await page.click("#mu-mute");
  await expect(page.locator("#mu-msg")).toContainText("1 of 3", { timeout: 10_000 });
  await page.click("#mu-stop");
  await expect(page.locator("#mu-msg")).toContainText("Press Mute again to carry on");
  await expect(page.locator("#mu-mute")).toHaveText(/Mute [12] pirates? on Emerald/);
  await page.click("#mu-mute");
  await expect(page.locator("#mu-mute")).toHaveText("All muted", { timeout: 15_000 });
  expect((await calls(page, "game_command")).map((c: any) => c.command.pirate)).toEqual(["Grimbilge", "Lonelykeel", "Saltbilge"]);
});

test("nothing spills at 280 px", async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 1000 });
  await start(page, base, { __listFile: [e("Averyveryverylongpiratename-East"), e("Saltbilge")] });
  await page.click("#mu-open");
  await expect(page.locator("#mu-mute")).toBeVisible();
  expect(await page.evaluate(() => [...document.querySelectorAll("#mute-panel *, #lists *")].filter((x) => x.getBoundingClientRect().right > 280.5).map((x) => x.id || x.tagName))).toEqual([]);
});
