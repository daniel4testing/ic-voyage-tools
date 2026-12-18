// Officer hand-off: A gives the pillage as a code; B takes it over and carries on from their own log.
import { expect, test } from "@playwright/test";
import { PENGYBR, TANGE, append, fakeNative } from "./fake-native";

const CHAT_A = "C:\\logs\\Pengybr_emerald_x", CHAT_B = "C:\\logs\\Tange_emerald_x";
const greedy = (t: string, who: string) => `[${t}] ${who} swings a devious blow against Wild Dagger, jarring some treasure loose!\n`;
const won = (t: string) => `[${t}] The victors plundered 50,000 pieces of eight and 3 units of goods from the defeated vessel.\n[${t}] Ye received 100 pieces of eight as your initial cut of the booty!\n`;
const start = "[19:00:00] Going aboard the Hot Carp...\n[19:00:05] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n";

test("hand off a pillage to another officer, who carries on and never pays twice", async ({ browser }) => {
  // Officer A: a pillage in progress, two battles, and Marrowind already paid
  const pillageA = { startedAt: "19:00:05", ended: false, crew: {}, battles: [
    { id: 1, enemy: "Cowardly Lamprey", startedAt: "19:05:00", result: "won", melee: true, greedies: { Marrowind: 2, Seaspray: 1 }, plunder: 50000 },
    { id: 2, enemy: "Thick Bass", startedAt: "19:20:00", result: "won", melee: true, greedies: { Seaspray: 1 }, plunder: 50000 },
  ] };
  const a = await (await browser.newContext()).newPage();
  await fakeNative(a, { windows: [PENGYBR], files: { [CHAT_A]: "" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT_A }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off",
    "ivt_pillage:pengybr@emerald": JSON.stringify(pillageA), "ivt_paid:pengybr@emerald": JSON.stringify({ Marrowind: 10000 }) } });
  await a.goto("/");
  await a.waitForTimeout(1500);
  await a.click('.tabs [data-tab="pillage"]');
  await a.click("#handoff-give");
  await expect(a.locator("#handoff-give-status")).toContainText("2 battles, 4 greedies, 1 pirate already paid");
  const code = await a.locator("#handoff-code").inputValue();
  expect(code).toMatch(/^IVT1-/);

  // Officer B: takes over
  const b = await (await browser.newContext()).newPage();
  await fakeNative(b, { windows: [TANGE], files: { [CHAT_B]: start }, settings: { ivt_log_paths: JSON.stringify({ "tange@emerald": CHAT_B }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off" } });
  await b.goto("/");
  await b.waitForTimeout(1200);
  await b.click('.tabs [data-tab="pillage"]');
  await b.click("#handoff-take");
  await b.fill("#handoff-paste", code.slice(0, 30)); // a cut-off paste
  await expect(b.locator("#handoff-preview")).toContainText("damaged or incomplete");
  await expect(b.locator("#handoff-go")).toBeDisabled();
  await b.fill("#handoff-paste", code);
  await expect(b.locator("#handoff-preview")).toHaveText("Says it's from Pengybr. Pengybr's pillage since 19:00: 2 battles, 4 greedies, 1 pirate already paid.");
  await expect(b.locator("#handoff-details")).toContainText("Marked as already paid: Marrowind 10,000");
  await expect(b.locator("#handoff-details")).toContainText("Same as yours");
  await b.click("#handoff-go");
  await expect(b.locator("#pay-status")).toContainText("Took over Pengybr's pillage");
  await b.click("#gv-pillage");
  const marrow = b.locator("#greedy-rows tr", { hasText: "Marrowind" });
  await expect(marrow).toContainText("Paid");
  // B's own log carries on: a third battle
  await append(b, CHAT_B, "[19:40:00] You intercepted the Xebec 'Bright Halibut'!\n" + greedy("19:41:00", "Seaspray") + won("19:42:00"));
  await expect(b.locator("#greedy-rows tr", { hasText: "Seaspray" })).toContainText("3");
  await expect(b.locator("#pillage-summary")).toContainText("3 battles");
  // Paying skips Marrowind (paid by A)
  await expect(b.locator("#pay-btn")).toContainText("Pay 1 pirate");
});

test("signed in: a short BRN- code instead of the long one, and the other officer can type it", async ({ browser }) => {
  const pillageA = { startedAt: "19:00:05", ended: false, crew: {}, battles: [
    { id: 1, enemy: "Cowardly Lamprey", startedAt: "19:05:00", result: "won", melee: true, greedies: { Marrowind: 2 }, plunder: 50000 },
  ] };
  const a = await (await browser.newContext()).newPage();
  await fakeNative(a, { windows: [PENGYBR], signedIn: true, files: { [CHAT_A]: "" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT_A }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off",
    "ivt_pillage:pengybr@emerald": JSON.stringify(pillageA) } });
  await a.goto("/");
  await a.click('.tabs [data-tab="pillage"]');
  await a.click("#handoff-give");
  await expect(a.locator("#handoff-short")).toHaveText("BRN-K7Q2-M9XD");
  await expect(a.locator("#handoff-code")).toBeHidden();
  await a.click("#handoff-copy");
  expect(await a.evaluate(() => (window as any).__clipboard)).toBe("BRN-K7Q2-M9XD");
  const stored = await a.evaluate(() => (window as any).__handoffs);

  const b = await (await browser.newContext()).newPage();
  await fakeNative(b, { windows: [TANGE], files: { [CHAT_B]: start }, settings: { ivt_log_paths: JSON.stringify({ "tange@emerald": CHAT_B }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off" } });
  await b.goto("/");
  await b.evaluate((h) => { (window as any).__handoffs = h; }, stored);
  await b.click('.tabs [data-tab="pillage"]');
  await b.click("#handoff-take");
  await b.fill("#handoff-paste", "brn-2222-2222");
  await expect(b.locator("#handoff-preview")).toHaveText("No hand-off with that code.");
  await b.fill("#handoff-paste", "brn k7q2 m9xd"); // typed loosely, the way it might come from game chat
  await expect(b.locator("#handoff-preview")).toContainText("Says it's from Pengybr.");
  await expect(b.locator("#handoff-go")).toBeEnabled();
});
