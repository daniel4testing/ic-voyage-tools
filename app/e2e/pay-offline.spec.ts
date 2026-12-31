// A pirate who's logged off: the game refuses the payment, and the app stops asking to pay them.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const greedy = (t: string, who: string) => `[${t}] ${who} swings a devious blow against Wild Dagger, jarring some treasure loose!\n`;
const won = (t: string) => `[${t}] The victors plundered 50,000 pieces of eight and 3 units of goods from the defeated vessel.\n[${t}] Ye received 100 pieces of eight as your initial cut of the booty!\n`;
const start = "[21:11:34] Going aboard the Hot Carp...\n[21:11:35] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n";
const pays = (page: any) => page.evaluate(() => ((window as any).__typed ?? []).filter((t: any) => t.command.kind === "pay").map((t: any) => t.command.pirate));

test("'That user is not online': left out of the Pay button until Try again", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: "" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off",
    ivt_rules: JSON.stringify({ rate: 200, minGreedies: 1 }) } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, start + "[21:20:00] You intercepted the Xebec 'Hot Mummichog'!\n" + greedy("21:21:00", "Moonbilge") + greedy("21:21:10", "Gannetkeel") + won("21:22:00"));
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#gv-pillage");
  await expect(page.locator("#pay-btn")).toHaveText("Pay 2 pirates (400 PoE)");
  await page.click("#pay-btn");
  await page.click("#pay-go");
  // Gannetkeel logged off: the game refuses; Moonbilge is paid
  await expect.poll(() => pays(page)).toEqual(["Gannetkeel"]);
  await append(page, CHAT, "[22:00:00] Unable to pay: That user is not online.\n");
  await expect.poll(() => pays(page)).toEqual(["Gannetkeel", "Moonbilge"]);
  await append(page, CHAT, "[22:00:05] Success: 200 pieces of eight sent to Moonbilge.\n");
  await expect(page.locator("#pay-status")).toHaveText("1 paid, 1 offline (not paid).");
  await expect(page.locator("#greedy-rows tr", { hasText: "Gannetkeel" })).toContainText("Offline: not paid");
  await expect(page.locator("#pay-btn")).toHaveText("Nobody left to pay"); // not asking to pay Gannetkeel again
  // Another battle: only those online are offered; Gannetkeel stays out
  await append(page, CHAT, "[22:10:00] You intercepted the Xebec 'Thick Bass'!\n" + greedy("22:11:00", "Moonbilge") + greedy("22:11:10", "Gannetkeel") + won("22:12:00"));
  await expect(page.locator("#pay-btn")).toHaveText("Pay 1 pirate (200 PoE)");
  // Gannetkeel's back: Try again puts him in the next payment, with everything he's owed
  await page.locator("#greedy-rows tr", { hasText: "Gannetkeel" }).locator("button", { hasText: "Try again" }).click();
  await expect(page.locator("#pay-btn")).toHaveText("Pay 2 pirates (600 PoE)");
});
