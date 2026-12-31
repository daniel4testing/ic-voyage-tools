// Paying after each battle (pirates paid earlier get the difference), and one message typed at a time.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1796852243486.log";
const greedy = (t: string, who: string) => `[${t}] ${who} swings a devious blow against Wild Dagger, jarring some treasure loose!\n`;
const won = (t: string) => `[${t}] The victors plundered 50,000 pieces of eight and 3 units of goods from the defeated vessel.\n[${t}] Ye received 100 pieces of eight as your initial cut of the booty!\n`;
const start = "[21:11:34] Going aboard the Hot Carp...\n[21:11:35] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n";
const typed = (page: any) => page.evaluate(() => (window as any).__typed ?? []);
/** Plays the game's part: confirms each /pay that was typed. */
async function confirmPays(page: any, from = 0) {
  const pays = (await typed(page)).filter((t: any) => t.command.kind === "pay").slice(from);
  for (const p of pays) await append(page, CHAT, `[22:00:00] Success: ${p.command.amount.toLocaleString("en-US")} pieces of eight sent to ${p.command.pirate}.\n`);
  return pays;
}

test("pirates paid after an earlier battle are paid the difference after the next one", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: "" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off",
    ivt_rules: JSON.stringify({ rate: 200, minGreedies: 1 }) } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  // Battle 1: Moonbilge 2, Gannetkeel 1 (and me)
  await append(page, CHAT, start + "[21:20:00] You intercepted the Xebec 'Hot Mummichog'!\n" + greedy("21:21:00", "Moonbilge") + greedy("21:21:10", "Moonbilge") + greedy("21:21:20", "Gannetkeel") + greedy("21:21:30", "Pengybr") + won("21:22:00"));
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#gv-pillage");
  await expect(page.locator("#pay-btn")).toHaveText("Pay 2 pirates (600 PoE)");
  await page.click("#pay-btn");
  await page.click("#pay-go");
  await expect.poll(async () => (await typed(page)).filter((t: any) => t.command.kind === "pay").length).toBe(1);
  let sent = await confirmPays(page, 0);
  await expect.poll(async () => (await typed(page)).filter((t: any) => t.command.kind === "pay").length).toBe(2);
  sent = await confirmPays(page, 1);
  await expect(page.locator("#pay-btn")).toHaveText("Nobody left to pay");

  // Battle 2 against a ship with the same name: Moonbilge 1 more, Reedkeel new
  await append(page, CHAT, "[21:40:00] You intercepted the Xebec 'Hot Mummichog'!\n" + greedy("21:41:00", "Moonbilge") + greedy("21:41:10", "Reedkeel") + won("21:42:00"));
  await expect(page.locator("#pay-btn")).toHaveText("Pay 2 pirates (400 PoE)");
  await expect(page.locator("#greedy-rows tr", { hasText: "Moonbilge" })).toContainText("200 more owed");
  await expect(page.locator("#greedy-rows tr", { hasText: "Gannetkeel" })).toContainText("Paid");
  await page.click("#pay-btn");
  await page.click("#pay-go");
  await expect.poll(async () => (await typed(page)).filter((t: any) => t.command.kind === "pay").length).toBe(3);
  await confirmPays(page, 2);
  await expect.poll(async () => (await typed(page)).filter((t: any) => t.command.kind === "pay").length).toBe(4);
  await confirmPays(page, 3);
  const all = (await typed(page)).filter((t: any) => t.command.kind === "pay").map((t: any) => [t.command.pirate, t.command.amount]);
  expect(all).toEqual([["Moonbilge", 400], ["Gannetkeel", 200], ["Moonbilge", 200], ["Reedkeel", 200]]); // only the difference
  await expect(page.locator("#pay-btn")).toHaveText("Nobody left to pay");
  await expect(page.locator("#greedy-rows tr", { hasText: "Moonbilge" })).toContainText("Paid");
});

test("messages held during a puzzle are typed one after another, never at the same time", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { windows: [PENGYBR], clientLogs: [GAME],
    files: { [CHAT]: "", [GAME]: "2026/12/11 21:00:00:000 INFO hn.doLog: Opened debug log.\n" },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off", ivt_greedy_post: "auto" } });
  await page.addInitScript(() => { (window as any).__typingMs = 1500; }); // typing takes a while
  await page.goto("/");
  await page.clock.runFor(18_000); // the game log is linked
  await append(page, GAME, "2026/12/11 21:15:00:000 INFO hn.doLog: Entering game navi.NaviObject:2(Pengybr):0.\n");
  await page.clock.runFor(2000);
  // Two battles end while puzzling: two greedy counts are held
  await append(page, CHAT, start + "[21:20:00] You intercepted the Xebec 'Hot Mummichog'!\n" + greedy("21:21:00", "Moonbilge") + won("21:22:00") +
    "[21:30:00] You intercepted the Xebec 'Hot Mummichog'!\n" + greedy("21:31:00", "Gannetkeel") + won("21:32:00"));
  await page.clock.runFor(8000);
  expect((await typed(page)).length).toBe(0); // held
  // The puzzle ends: both posts go, one after the other
  await append(page, GAME, "2026/12/11 21:35:00:000 INFO hn.doLog: Popped top of stack into view [fromStack=class a, replaced=class com.threerings.piracy.puzzle.duty.navi.NaviPanel]\n");
  await page.clock.runFor(15_000);
  const spans = await typed(page);
  expect(spans.length).toBeGreaterThanOrEqual(2);
  for (let i = 1; i < spans.length; i++) expect(spans[i].start).toBeGreaterThanOrEqual(spans[i - 1].end); // no overlap
});
