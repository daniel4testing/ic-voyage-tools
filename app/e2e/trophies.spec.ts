// Kraken trophies on the Crew tab (1.8): looking a pirate up, job applicants, and how often Yoweb is asked.
import { expect, test, type Page } from "@playwright/test";
import { folded, group, trophyPage } from "../test/fixtures/trophy-page";
import { PENGYBR, append, calls, fakeNative, toMode } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = {
  windows: [PENGYBR],
  files: { [CHAT]: "[21:00:00] Going aboard the Imperial Barnacle...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_log_path: CHAT, ivt_checklist_hidden: "1", ivt_mode: "smh" },
  trophies: {
    "emerald:Barnaclebeard": trophyPage("Barnaclebeard", group("best", ["Deviled Eggs", "Rorschach", "Ink Splotch"]), folded("Barnaclebeard", 2)),
    "emerald:Barnaclebeard:2": trophyPage("Barnaclebeard", group("best", ["Deviled Eggs", "Rorschach", "Ink Splotch"]), group("Hidden", ["Krak Head"])),
    "emerald:Saltysue": trophyPage("Saltysue", group("", ["Hard Boiled", "Kraken Skulls", "Seal of Ink", "Hoard Thief"])),
    "emerald:Newfish": trophyPage("Newfish", group("", ["First Gold"])),
    "emerald:Nobody": trophyPage("Nobody"),
  } as Record<string, string>,
};
const asked = async (page: Page) => (await calls(page, "fetch_trophy_page")) as { pirate: string; group: number | null }[];
const row = (page: Page, name: string) => page.locator("#tro-rows > li", { hasText: name });

async function open(page: Page, w: Parameters<typeof fakeNative>[1] = world) {
  await page.clock.install({ time: new Date(2026, 11, 23, 21, 0, 0) });
  await fakeNative(page, w);
  await page.goto("/");
  await page.clock.runFor(4_000);
  await page.click('.tabs [data-tab="crew"]');
}

test("look up a pirate: suggestions from the log, best trophies, the hidden ones 6 seconds later", async ({ page }) => {
  await open(page);
  await append(page, CHAT, '[21:01:00] Barnaclebeard has applied for the posted job.\n[21:02:00] Barneyrubble global chats, "ahoy"\n');
  await page.clock.runFor(2_000);
  expect(await asked(page)).toHaveLength(0); // nothing is ticked and nobody was typed in
  await page.fill("#tro-name", "barn");
  await expect(page.locator("#tro-matches li")).toHaveText(["Barneyrubbleglobal chat 21:02", "Barnaclebeardapplied 21:01"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(row(page, "Barnaclebeard").locator(".tro-tags")).toHaveText("EggsDeviled Eggs3/4Bombs: …InkRorschach2/3");
  await page.clock.runFor(4_000);
  expect(await asked(page)).toHaveLength(1);
  await page.clock.runFor(3_000);
  await expect(row(page, "Barnaclebeard").locator(".tro-tags")).toHaveText("EggsDeviled Eggs3/4BombsKrak Head2/3InkRorschach2/3");
  expect((await asked(page)).map((a) => a.group)).toEqual([null, 2]);

  // Once a day, even if they're looked up again
  await page.click('[aria-label="Take Barnaclebeard off this list"]');
  await expect(page.locator("#tro-rows > li")).toHaveCount(0);
  await page.fill("#tro-name", "BARNACLEBEARD");
  await page.keyboard.press("Enter");
  await page.clock.runFor(30_000);
  await expect(row(page, "Barnaclebeard")).toContainText("Krak Head");
  expect(await asked(page)).toHaveLength(2);
});

test("ticking Kraken shows applicants and jobbers aboard, one page every 6 seconds", async ({ page }) => {
  await open(page);
  await append(page, CHAT, "[21:01:00] Saltysue has taken a job with 'Midnight Aurora'.\n[21:01:01] Saltysue has come aboard.\n[21:01:02] Crewmate has come aboard.\n[21:02:00] Newfish has applied for the posted job.\n");
  await page.clock.runFor(2_000);
  await expect(page.locator("#applicants-wrap")).toBeVisible();
  await page.click("#tro-pick summary");
  await page.check("#tro-on");
  await expect(page.locator("#applicants-wrap")).toBeHidden(); // they're on the trophies card now
  await page.clock.runFor(2_000);
  expect(await asked(page)).toHaveLength(1);
  await page.clock.runFor(6_000);
  expect((await asked(page)).map((a) => a.pirate)).toEqual(["Newfish", "Saltysue"]); // not Crewmate, who isn't a jobber
  await expect(row(page, "Newfish").locator(".tro-tags")).toHaveText("Eggs: noneBombs: noneInk: none");
  await expect(row(page, "Saltysue").locator(".tro-tags")).toHaveText("EggsHard Boiled4/4BombsKraken Skulls1/3InkSeal of Ink3/3");
  await page.click('.tro-chip:text("Chests")');
  await expect(row(page, "Saltysue")).toContainText("Hoard Thief2/4");
  await page.reload();
  await page.clock.runFor(10_000);
  await expect(page.locator("#tro-summary")).toHaveText("Kraken");
});

test("a wrong name, Yoweb not answering, and Pillage mode", async ({ page }) => {
  await open(page);
  await page.fill("#tro-name", "not a name");
  await page.keyboard.press("Enter");
  await expect(page.locator("#tro-problem")).toHaveText("Type one pirate's name, letters only.");
  await page.fill("#tro-name", "Nobody");
  await page.keyboard.press("Enter");
  await expect(row(page, "Nobody")).toContainText("Is the name right?");
  await page.fill("#tro-name", "Downtime");
  await page.keyboard.press("Enter");
  await page.clock.runFor(60_000);
  await expect(row(page, "Downtime")).toContainText("Trying again in an hour");
  expect(await asked(page)).toHaveLength(2);
  await toMode(page, "pillage");
  await page.click('.tabs [data-tab="crew"]');
  await expect(page.locator("#tro-wrap")).toBeHidden();
  await expect(page.locator("#tro-pick")).toBeHidden();
});

test("skills and trophies share the 6 seconds", async ({ page }) => {
  await open(page, { ...world, pages: { "emerald:Newfish": "<html></html>" }, settings: { ...world.settings, ivt_trophies_on: "true", ivt_skill_pick: '["Gunning"]' } });
  await append(page, CHAT, "[21:02:00] Newfish has applied for the posted job.\n");
  await page.clock.runFor(3_000);
  const both = async () => (await asked(page)).length + (await calls(page, "fetch_pirate_page")).length;
  expect(await both()).toBe(1);
  await page.clock.runFor(6_000);
  expect(await both()).toBe(2);
});

test("fits a 280 px window", async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 800 });
  await open(page, { ...world, settings: { ...world.settings, ivt_trophies_on: "true" } });
  await append(page, CHAT, "[21:02:00] Barnaclebeard has applied for the posted job.\n");
  await page.clock.runFor(14_000);
  await expect(row(page, "Barnaclebeard")).toContainText("Krak Head");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(280);
  expect(await page.locator("#tro-wrap *").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().right > 281).length)).toBe(0);
});
