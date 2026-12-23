import { expect, test } from "@playwright/test";
import { append, calls, fakeNative, type World } from "./fake-native";

// The first Mac beta: who's playing comes from the chat log's name, and nothing is typed into the game.
test.use({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)" });

const LOG = "/Users/me/Documents/Pengybr_emerald_chat";
const T = 1_797_000_000_000;
const world = (more: Partial<World> = {}): World => ({
  files: { [LOG]: "[20:00:00] Ahoy\n" },
  mac: { open: true, startedMs: T, logs: [{ path: LOG, modified_ms: T + 5000 }] },
  settings: { ivt_autoplank: "on", ivt_post: "auto", ivt_greedy_post: "auto", ivt_thanks: "on", ivt_kraken_warn: "post" },
  ...more,
});
const clip = (page: any) => page.evaluate(() => (window as any).__clipboard);
const ready = (page: any) => expect(page.locator("#who")).toHaveText("Pengybr");

test("the pirate comes from the chat log, and changes with it", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  await ready(page);
  await page.click("#tab-btn-settings, [data-tab=settings]");
  await expect(page.locator("#client")).toHaveText("Pengybr on Emerald");
  await expect(page.locator("#log")).toHaveText("Pengybr_emerald_chat");
  await page.evaluate((t) => { (window as any).__mac = { open: true, startedMs: t, logs: [{ path: "/Users/me/Tange_emerald_x", modified_ms: t + 200_000 }, { path: "/Users/me/Documents/Pengybr_emerald_chat", modified_ms: t + 5000 }] }; }, T);
  await expect(page.locator("#who")).toHaveText("Tange", { timeout: 8000 });
});

test("an open game with no chat log yet says so", async ({ page }) => {
  await fakeNative(page, world({ mac: { open: true, startedMs: T, logs: [] }, files: {}, showGuide: true }));
  await page.goto("/");
  await page.click("#guide-next");
  await expect(page.locator("#guide-body")).toContainText("The game is open, but no chat log found yet");
  await expect(page.locator("#guide-body")).toContainText("Your Mac may ask");
  await page.click("#guide-skip");
  await page.click("[data-tab=settings]");
  await expect(page.locator("#client")).toContainText("The game is open.");
});

test("folders aren't looked in before the terms are accepted", async ({ page }) => {
  await fakeNative(page, world({ showTerms: true }));
  await page.goto("/");
  await page.waitForTimeout(3500);
  expect(await calls(page, "mac_game")).toHaveLength(0);
  await page.click("#terms-yes");
  await ready(page);
});

test("a warning copies /plank, even with auto-plank saved as on, and the game's answer ticks it off", async ({ page }) => {
  await fakeNative(page, world({ blocklist: [{ pirate: "Topid", ocean: "Emerald", reason: "Lazes" }] }));
  await page.goto("/");
  await ready(page);
  await page.waitForTimeout(1500);
  await append(page, LOG, "[20:01:00] Topid has come aboard.\n");
  await page.click("[data-tab=warnings]");
  await page.getByRole("button", { name: "Copy /plank" }).click();
  expect(await clip(page)).toBe("/plank Topid");
  await expect(page.locator(".plank")).toContainText("Copied /plank Topid. Paste it in the game's chat.");
  expect(await calls(page, "game_command")).toHaveLength(0);
  await append(page, LOG, "[20:01:10] Pengybr forced Topid to walk the plank.\n");
  await expect(page.locator(".plank")).toContainText("Walked the plank");
});

test("greedy pay: each /pay to copy, ticked off by the game", async ({ page }) => {
  const pillage = { startedAt: "20:00:00", ended: false, crew: {}, battles: [{ id: 1, enemy: "Bad Ship", startedAt: "20:00:00", endedAt: "20:10:00", result: "won", melee: true, greedies: { Tange: 3, Bob: 1 } }] };
  await fakeNative(page, world({ settings: { "ivt_pillage:pengybr@emerald": JSON.stringify(pillage) } }));
  await page.goto("/");
  await ready(page);
  await page.click("[data-tab=pillage]");
  const rows = page.locator("#greedy-cmds li");
  await expect(rows).toHaveCount(2);
  await expect(page.locator("#pay-btn")).toBeHidden();
  await rows.first().getByRole("button").click();
  const line = await clip(page);
  expect(line).toMatch(/^\/pay Tange \d+$/);
  await expect(page.locator("#pay-status")).toContainText("Paste it in the game's chat");
  await page.waitForTimeout(1500); // the log is being read by now
  await append(page, LOG, `[20:12:00] Success: ${Number(line.split(" ")[2]).toLocaleString("en-US")} pieces of eight sent to Tange.\n`);
  await expect(rows).toHaveCount(1);
});

test("nothing on any tab offers to type, and it says Mac, not PC", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  await ready(page);
  for (const id of ["summary-post", "greedy-battle-btn", "greedy-post-btn", "greedy-post", "pay-btn", "thanks-on", "post-btn", "post-mode", "autoplank", "hold-puzzle", "auto-update", "update-check", "gunner-auto", "hunt-report-post", "kr-post", "paycard-pay"]) {
    expect(await page.locator(`#${id}`).evaluate((e) => (e as HTMLElement).offsetParent === null || getComputedStyle(e).display === "none"), id).toBe(true);
    }
  const shown = await page.evaluate(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let s = ""; while (w.nextNode()) if (!["SCRIPT", "STYLE"].includes(w.currentNode.parentElement!.tagName)) s += w.currentNode.textContent + "\n"; return s; });
  expect(shown).not.toMatch(/\bPC\b/);
  await page.click("[data-tab=pillage]");
  await page.click("#thanks-copy");
  expect(await clip(page)).toMatch(/^\/vessel \/shout Thanks/);
});

for (const width of [300, 340, 360]) test(`the list buttons aren't cut at ${width} px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 700 });
  await fakeNative(page, world({ signedIn: true }));
  await page.goto("/");
  await ready(page);
  for (const b of await page.locator(".list-actions button").all()) expect(await b.evaluate((e) => e.scrollWidth <= e.clientWidth + 0.5)).toBe(true);
});
