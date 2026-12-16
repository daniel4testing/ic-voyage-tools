// 1.5.8: a pirate added to a shared list reaches the other officers within about a minute while they
// play (it was every 15 minutes, so a just-added pirate could board unwarned).
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative, type FakeList } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const icList: FakeList = { id: "L1", name: "IC blocklist", owner: "Primer", role: "member", showReasons: true, invite: "https://lists.example/l/ICxxxxxxxx", joined: true, version: 1,
  entries: [{ pirate: "Bloodx", ocean: "Emerald", reason: "Never defends" }], members: [] } as any;
const base = { windows: [PENGYBR], signedIn: true, sharedLists: [icList], files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } };
const listGets = async (page: any) => (await calls(page, "lists_api")).filter((c: any) => c.method === "GET" && c.path === "/api/lists/L1").length;
const time = (page: any) => page.evaluate(() => new Date().toTimeString().slice(0, 8));

test("the owner adds a pirate: this officer is warned about them about a minute later", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, base);
  await page.goto("/");
  await page.clock.runFor(3000);
  const before = await listGets(page);
  // The owner adds Neewtebni on their PC
  await page.evaluate(() => { const l = (window as any).__lists[0]; l.entries.push({ pirate: "Neewtebni", ocean: "Emerald", reason: "SL in fray" }); l.version++; });
  await page.clock.runFor(75_000);
  expect(await listGets(page)).toBeGreaterThan(before);
  await append(page, CHAT, `[${await time(page)}] Neewtebni has come aboard.\n`);
  await page.clock.runFor(2000);
  await expect(page.locator("#alerts li").first()).toContainText("SL in fray");
});

test("a minute of checks only while the game runs; otherwise every 15 minutes", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { ...base, windows: [] }); // no game running
  await page.goto("/");
  await page.clock.runFor(3000);
  const before = await listGets(page);
  await page.clock.runFor(5 * 60_000);
  expect(await listGets(page)).toBeLessThanOrEqual(before + 1);
});

test("the owner's member count reads as people, not listed pirates", async ({ page }) => {
  await fakeNative(page, { ...base, sharedLists: [{ ...icList, role: "owner", members: [{ id: "u2", name: "Asterius", role: "member" }] } as any] });
  await page.goto("/");
  await page.waitForTimeout(1500);
  await page.click("#lists-manage-btn");
  await page.selectOption("#lm-list", "L1");
  await expect(page.locator("#lm-about")).toHaveText("A shared list you own. Shared with 1 person (not counting you).");
});
