// Officer hand-off: A gives the pillage as a code; B takes it over and carries on from their own log.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, TANGBARREL, append, calls, fakeNative } from "./fake-native";

const CHAT_A = "C:\\logs\\Pengybr_emerald_x", CHAT_B = "C:\\logs\\Tangbarrel_emerald_x";
const greedy = (t: string, who: string) => `[${t}] ${who} swings a devious blow against Wild Dagger, jarring some treasure loose!\n`;
const won = (t: string) => `[${t}] The victors plundered 50,000 pieces of eight and 3 units of goods from the defeated vessel.\n[${t}] Ye received 100 pieces of eight as your initial cut of the booty!\n`;
const start = "[19:00:00] Going aboard the Hot Carp...\n[19:00:05] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n";

const longCode = (p: Page) => p.evaluate(() => (window as any).__handoffs["K7Q2M9XD"] as string);
const onePillage = (signedIn: boolean) => ({ windows: [PENGYBR], signedIn, files: { [CHAT_A]: "" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT_A }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off",
  "ivt_pillage:pengybr@emerald": JSON.stringify({ startedAt: "19:00:05", ended: false, crew: {}, battles: [
    { id: 1, enemy: "Cowardly Lamprey", startedAt: "19:05:00", result: "won", melee: true, greedies: { Marrowind: 2 }, plunder: 50000 }] }) } });
const openHandoff = async (page: Page) => { await page.goto("/"); await page.click('.tabs [data-tab="pillage"]'); await page.click("#handoff-give"); };
const deliverSignIn = async (page: Page, extra: string) => {
  await expect.poll(async () => (await calls(page, "plugin:opener|open_url")).length).toBeGreaterThan(0);
  const url = ((await calls(page, "plugin:opener|open_url")) as any[]).at(-1).url as string;
  await page.evaluate((q) => (window as any).__deliver("login-callback", q), `${extra}&state=${new URL(url).searchParams.get("state")}`);
};

test("hand off a pillage to another officer, who carries on and never pays twice", async ({ browser }) => {
  // Officer A: a pillage in progress, two battles, and Marrowind already paid
  const pillageA = { startedAt: "19:00:05", ended: false, crew: {}, battles: [
    { id: 1, enemy: "Cowardly Lamprey", startedAt: "19:05:00", result: "won", melee: true, greedies: { Marrowind: 2, Seaspray: 1 }, plunder: 50000 },
    { id: 2, enemy: "Thick Bass", startedAt: "19:20:00", result: "won", melee: true, greedies: { Seaspray: 1 }, plunder: 50000 },
  ] };
  const a = await (await browser.newContext()).newPage();
  await fakeNative(a, { windows: [PENGYBR], signedIn: true, files: { [CHAT_A]: "" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT_A }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off",
    "ivt_pillage:pengybr@emerald": JSON.stringify(pillageA), "ivt_paid:pengybr@emerald": JSON.stringify({ Marrowind: 10000 }) } });
  await a.goto("/");
  await a.waitForTimeout(1500);
  await a.click('.tabs [data-tab="pillage"]');
  await a.click("#handoff-give");
  await expect(a.locator("#handoff-give-status")).toContainText("2 battles, 4 greedies, 1 pirate already paid");
  await expect(a.locator("#handoff-short")).toHaveText("BRN-K7Q2-M9XD");
  const code = await longCode(a); // what the short code stands for: codes from older apps can still be pasted
  expect(code).toMatch(/^IVT1-/);

  // Officer B: takes over
  const b = await (await browser.newContext()).newPage();
  await fakeNative(b, { windows: [TANGBARREL], files: { [CHAT_B]: start }, settings: { ivt_log_paths: JSON.stringify({ "tangbarrel@emerald": CHAT_B }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off" } });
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

test("a short BRN- code, and the other officer can type it", async ({ browser }) => {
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
  await a.click("#handoff-copy");
  expect(await a.evaluate(() => (window as any).__clipboard)).toBe("BRN-K7Q2-M9XD");
  const stored = await a.evaluate(() => (window as any).__handoffs);

  const b = await (await browser.newContext()).newPage();
  await fakeNative(b, { windows: [TANGBARREL], files: { [CHAT_B]: start }, settings: { ivt_log_paths: JSON.stringify({ "tangbarrel@emerald": CHAT_B }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off" } });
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

test("the code brings the Crew tab's list: pirates who boarded before the new pirate did show up", async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  await fakeNative(a, { windows: [PENGYBR], signedIn: true, files: { [CHAT_A]: start + "[19:01:00] Seaspray has come aboard.\n[19:02:00] Marrowind has come aboard.\n[19:03:00] Brinehart has come aboard.\n" },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT_A }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off",
      "ivt_pillage:pengybr@emerald": JSON.stringify({ startedAt: "19:00:05", ended: false, crew: {}, battles: [
        { id: 1, enemy: "Cowardly Lamprey", startedAt: "19:05:00", result: "won", melee: true, greedies: { Seaspray: 1 }, plunder: 50000 }] }) } });
  await a.goto("/");
  await a.waitForTimeout(1500);
  await a.click('.tabs [data-tab="pillage"]');
  await a.click("#handoff-give");
  await expect(a.locator("#handoff-give-status")).toContainText("3 pirates on the crew list");
  await expect(a.locator("#handoff-short")).toHaveText("BRN-K7Q2-M9XD");
  const code = await longCode(a);

  // B boarded later: their own log only saw Quillfin come aboard
  const b = await (await browser.newContext()).newPage();
  await fakeNative(b, { windows: [TANGBARREL], files: { [CHAT_B]: "[19:30:00] Going aboard the Hot Carp...\n[19:31:00] Quillfin has come aboard.\n" },
    settings: { ivt_log_paths: JSON.stringify({ "tangbarrel@emerald": CHAT_B }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off" } });
  await b.goto("/");
  await b.waitForTimeout(1500);
  await b.click('.tabs [data-tab="crew"]');
  await expect(b.locator("#crew-rows tr")).toHaveCount(1);
  await b.click('.tabs [data-tab="pillage"]');
  await b.click("#handoff-take");
  await b.fill("#handoff-paste", code);
  await expect(b.locator("#handoff-preview")).toContainText("3 pirates on the crew list");
  await b.click("#handoff-go");
  await b.click('.tabs [data-tab="crew"]');
  for (const p of ["Seaspray", "Marrowind", "Brinehart", "Quillfin"]) await expect(b.locator("#crew-rows")).toContainText(p);
  // B's own log carries on: Marrowind leaves
  await append(b, CHAT_B, "[19:45:00] Marrowind has left the vessel.\n");
  await expect(b.locator("#crew-rows")).not.toContainText("Marrowind");
});

test("not signed in: the panel says so, and signing in there gives the short code (never a long one)", async ({ page }) => {
  await fakeNative(page, onePillage(false));
  await openHandoff(page);
  await expect(page.locator("#handoff-give-problem")).toContainText("Sign in with Discord to get your code");
  await expect(page.locator("#handoff-copy")).toBeHidden();
  await expect(page.locator("#handoff-give-panel")).not.toContainText("IVT1-");
  await page.click("#handoff-signin");
  await deliverSignIn(page, "error=login_failed");
  await expect(page.locator("#handoff-give-problem")).toHaveText("Sign-in didn't finish. Try again.");
  await page.evaluate(() => { (window as any).__calls.length = 0; });
  await page.click("#handoff-signin");
  await deliverSignIn(page, "token=test-token");
  await expect(page.locator("#handoff-short")).toHaveText("BRN-K7Q2-M9XD");
  await expect(page.locator("#handoff-copy")).toBeVisible();
  await expect(page.locator("#handoff-signin")).toBeHidden();
  await expect(page.locator("#handoff-give-problem")).toBeHidden();
});

test("no server: it says why, keeps the pillage, and Try again gets the short code", async ({ page }) => {
  await fakeNative(page, onePillage(true));
  await page.goto("/");
  await page.evaluate(() => { (window as any).__handoffDown = "offline"; });
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#handoff-give");
  await expect(page.locator("#handoff-give-problem")).toContainText("Couldn't reach Barnacle's server");
  await expect(page.locator("#handoff-copy")).toBeHidden();
  await expect(page.locator("#pillage-summary")).toContainText("1 battle");
  await page.evaluate(() => { (window as any).__handoffDown = null; });
  await page.click("#handoff-retry");
  await expect(page.locator("#handoff-short")).toHaveText("BRN-K7Q2-M9XD");
  await expect(page.locator("#handoff-give-problem")).toBeHidden();
});

test("a sign-in that ran out: asks to sign in again", async ({ page }) => {
  await fakeNative(page, onePillage(true));
  await page.goto("/");
  await page.evaluate(() => { (window as any).__handoffDown = "expired"; });
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#handoff-give");
  await expect(page.locator("#handoff-give-problem")).toContainText("sign-in has run out");
  await expect(page.locator("#handoff-signin")).toBeVisible();
});

test("Pay opens Start paying above the Pay button, fully in view on a short window", async ({ page }) => {
  await page.setViewportSize({ width: 370, height: 560 });
  await fakeNative(page, onePillage(true));
  await page.goto("/");
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#rules summary");
  await page.click("#pay-btn");
  await expect(page.locator("#pay-confirm")).toBeInViewport({ ratio: 1 });
  await expect(page.locator("#pay-go")).toBeInViewport({ ratio: 1 });
  const go = await page.locator("#pay-confirm").boundingBox(), pay = await page.locator("#pay-btn").boundingBox();
  expect(go!.y + go!.height).toBeLessThanOrEqual(pay!.y);
});
