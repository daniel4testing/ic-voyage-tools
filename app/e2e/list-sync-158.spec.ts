// 1.5.8: a pirate added to a shared list reaches the other officers within about a minute while they
// play (it was every 15 minutes, so a just-added pirate could board unwarned). 1.6.1: see below.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative, type FakeList } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const icList: FakeList = { id: "L1", name: "IC blocklist", owner: "Primer", role: "member", showReasons: true, invite: "https://lists.example/l/ICxxxxxxxx", joined: true, version: 1,
  entries: [{ pirate: "Bilgesnout", ocean: "Emerald", reason: "Left the pillage early" }], members: [] } as any;
const base = { windows: [PENGYBR], signedIn: true, sharedLists: [icList], files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } };
const listGets = async (page: any) => (await calls(page, "lists_api")).filter((c: any) => c.method === "GET" && c.path === "/api/lists/L1").length;
const time = (page: any) => page.evaluate(() => new Date().toTimeString().slice(0, 8));

// 1.6.1: every minute only while aboard with something happening; right away on going aboard and when a pirate
// applies or boards (that pirate checked again against the fresh copy); otherwise every 15 minutes. One request
// (POST /api/lists/check) for all lists.
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1.log";
const gline = (text: string) => `2026/12/14 20:00:00:000 INFO hn.doLog: ${text}\n`;
const checks = async (page: any) => (await calls(page, "lists_api")).filter((c: any) => c.method === "POST" && c.path === "/api/lists/check").length;
const addNewtbarrel = (page: any) => page.evaluate(() => { const l = (window as any).__lists[0]; l.entries.push({ pirate: "Newtbarrel", ocean: "Emerald", reason: "Left mid-fray" }); l.version++; });

test("aboard and busy: a pirate the owner adds reaches this officer within about a minute", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, base);
  await page.goto("/");
  await page.clock.runFor(3000);
  await append(page, CHAT, `[${await time(page)}] Seaspray has come aboard.\n`); // something happening on the ship
  await page.clock.runFor(70_000);
  await addNewtbarrel(page);
  const before = await listGets(page);
  await page.clock.runFor(75_000);
  expect(await listGets(page)).toBeGreaterThan(before);
  // the warning comes from the copy already here
  await append(page, CHAT, `[${await time(page)}] Newtbarrel has come aboard.\n`);
  await page.clock.runFor(2000);
  await expect(page.locator("#alerts li").first()).toContainText("Left mid-fray");
});

test("game open but nothing happening on a ship: every 15 minutes, in one request for all lists", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, base);
  await page.goto("/");
  await page.clock.runFor(30_000);
  const before = await checks(page);
  await page.clock.runFor(10 * 60_000);
  expect(await checks(page)).toBeLessThanOrEqual(before + 1);
  expect(await listGets(page)).toBeLessThanOrEqual(1); // fetched only when it changed (the first time)
});

test("a pirate added a moment ago boards a quiet ship: checked right away and warned", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, base);
  await page.goto("/");
  await page.clock.runFor(90_000); // the last check is over a minute old
  await addNewtbarrel(page);        // the copy here doesn't have Newtbarrel yet
  await append(page, CHAT, `[${await time(page)}] Newtbarrel has come aboard.\n`);
  await page.clock.runFor(3000);
  await expect(page.locator("#alerts li").first()).toContainText("Left mid-fray");
});

test("off the ship by the game's own log: back to every 15 minutes, though the crew was busy", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { ...base, clientLogs: [GAME], files: { ...base.files, [GAME]: gline("Vessel change [ovid=-1, nvid=5399611]") } });
  await page.goto("/");
  await page.clock.runFor(3000);
  await append(page, CHAT, `[${await time(page)}] Seaspray has come aboard.\n`);
  await append(page, GAME, gline("Vessel change [ovid=5399611, nvid=-1]")); // stepped off
  await page.clock.runFor(70_000);
  const before = await checks(page);
  await page.clock.runFor(10 * 60_000);
  expect(await checks(page)).toBeLessThanOrEqual(before + 1);
});

test("a server from before 1.6.1 (no /check): each list is checked on its own, as before", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, base);
  await page.evaluate(() => { (window as any).__noCheck = true; });
  await page.goto("/");
  await page.evaluate(() => { (window as any).__noCheck = true; });
  await page.clock.runFor(90_000);
  await addNewtbarrel(page);
  await append(page, CHAT, `[${await time(page)}] Newtbarrel has come aboard.\n`);
  await page.clock.runFor(3000);
  await expect(page.locator("#alerts li").first()).toContainText("Left mid-fray");
});

test("the owner's member count reads as people, not listed pirates", async ({ page }) => {
  await fakeNative(page, { ...base, sharedLists: [{ ...icList, role: "owner", members: [{ id: "u2", name: "Astrobilge", role: "member" }] } as any] });
  await page.goto("/");
  await page.waitForTimeout(1500);
  await page.click("#lists-manage-btn");
  await page.selectOption("#lm-list", "L1");
  await expect(page.locator("#lm-about")).toHaveText("A shared list you own. Shared with 1 person (not counting you).");
});
