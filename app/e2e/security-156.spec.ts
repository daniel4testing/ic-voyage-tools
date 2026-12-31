// 1.5.6: fixes from the beta.6 security audit (Phil). M1 removed members, M2 pay limits and hand-off codes.
import { expect, test } from "@playwright/test";
import { PENGYBR, TANGBARREL, fakeNative, type FakeList } from "./fake-native";

const CHAT_B = "C:\\logs\\Tangbarrel_emerald_x";
const start = "[19:00:00] Going aboard the Hot Carp...\n[19:00:05] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n";

/** A hand-off code made in the page, like a crafted one would be. */
const craft = (page: import("@playwright/test").Page, rules: object) => page.evaluate(async (rules) => {
  const json = new TextEncoder().encode(JSON.stringify({ v: 1, from: "Famousofficer", at: Date.now(), paid: { Honestpirate: 999999 },
    pillage: { startedAt: "19:00:05", ended: false, crew: {}, battles: [{ id: 1, enemy: "Cowardly Lamprey", startedAt: "19:05:00", result: "won", melee: true, greedies: { Marrowind: 3, Honestpirate: 2 } }] }, rules }));
  const out = new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  return "IVT1-" + btoa(String.fromCharCode(...out)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}, rules);

const takeOverPage = async (page: import("@playwright/test").Page, extra: Record<string, string> = {}) => {
  await fakeNative(page, { windows: [TANGBARREL], files: { [CHAT_B]: start }, settings: { ivt_log_paths: JSON.stringify({ "tangbarrel@emerald": CHAT_B }), ivt_checklist_hidden: "1", ivt_auto_tabs: "off", ...extra } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
};

test("M2: Phil's crafted hand-off code can't change pay rules, and the preview shows what it claims", async ({ page }) => {
  await takeOverPage(page);
  const code = await craft(page, { mode: "perGreedy", rate: 50_000_000, pot: 0, minGreedies: 1, cap: 0, battles: "won", excludePlanked: true, excludeLeft: false, bonusOn: true, bonusAmount: 1_000_000_000_000, bonusWhen: "pillage", bonusTies: "each" });
  await page.click("#handoff-take");
  await page.fill("#handoff-paste", code);
  await expect(page.locator("#handoff-preview")).toContainText("Says it's from Famousofficer.");
  await expect(page.locator("#handoff-details")).toContainText("go over your limits (50,000,000 per greedy (limit 5,000), a 1,000,000,000,000 bonus (limit 100,000)), so yours stay");
  await expect(page.locator("#handoff-details")).toContainText("Marked as already paid: Honestpirate 999,999");
  await expect(page.locator("#handoff-rules")).toBeDisabled();
  await expect(page.locator("#handoff-rules")).not.toBeChecked();
  await page.click("#handoff-go");
  await expect(page.locator("#pay-status")).toContainText("so yours stay");
  // Still our own 5,000 per greedy: Marrowind's 3 greedies are 15,000, not 150,000,000
  await page.locator("#rules summary").click();
  await expect(page.locator("#r-rate")).toHaveValue("5,000");
  await page.click("#gv-pillage");
  await expect(page.locator("#greedy-rows tr", { hasText: "Marrowind" })).toContainText("15,000");
  await expect(page.locator("#pay-btn")).toContainText("15,000");
});

test("M2: with higher pay on, a code within 15k / 500k is used; above that never", async ({ page }) => {
  await takeOverPage(page, { ivt_allow_higher_pay: "true" });
  const rules = { rate: 12_000, minGreedies: 1, cap: 0, battles: "won", excludePlanked: true, excludeLeft: false, bonusOn: true, bonusAmount: 300_000, bonusWhen: "pillage", bonusTies: "each" };
  await page.click("#handoff-take");
  await page.fill("#handoff-paste", await craft(page, rules));
  await expect(page.locator("#handoff-rules")).toBeEnabled();
  await expect(page.locator("#handoff-details")).toContainText("Their pay rules: 12,000 per greedy, 300,000 top basher bonus. Yours: 5,000 per greedy.");
  await page.click("#handoff-go");
  await page.locator("#rules summary").click();
  await expect(page.locator("#r-rate")).toHaveValue("12,000");
  // 16k is over even the higher limit
  await page.click("#handoff-take");
  await page.fill("#handoff-paste", await craft(page, { ...rules, rate: 16_000 }));
  await expect(page.locator("#handoff-rules")).toBeDisabled();
});

test("M2: pay rules limits and the 'Allow higher pay' switch; pot mode is gone", async ({ page }) => {
  // An old save with pot mode goes back to the defaults
  await takeOverPage(page, { ivt_rules: JSON.stringify({ mode: "pot", rate: 5000, pot: 100000, minGreedies: 1, cap: 0, battles: "won", excludePlanked: true, excludeLeft: false }) });
  await page.locator("#rules summary").click();
  await expect(page.locator("#r-mode")).toHaveCount(0);
  await expect(page.locator("#r-pot")).toHaveCount(0);
  await expect(page.locator("#r-rate")).toHaveValue("5,000");
  await expect(page.locator("#r-limit-note")).toContainText("Up to 5,000 per greedy and a 100,000 bonus");
  await page.fill("#r-rate", "20000"); await page.locator("#r-rate").blur();
  await expect(page.locator("#r-rate")).toHaveValue("5,000");
  await expect(page.locator("#r-limit-note")).toContainText("Lowered to the limit.");
  await page.check("#r-allow-higher"); // the fake dialog clicks OK
  await expect(page.locator("#r-limit-note")).toContainText("Higher pay is on: up to 15,000 per greedy and a 500,000 bonus");
  await page.fill("#r-rate", "20000"); await page.locator("#r-rate").blur();
  await expect(page.locator("#r-rate")).toHaveValue("15,000");
  // Turning it off brings the rules back within the normal limits
  await page.uncheck("#r-allow-higher");
  await expect(page.locator("#r-rate")).toHaveValue("5,000");
  expect(await page.evaluate(() => localStorage.getItem("ivt_allow_higher_pay"))).toBe("false");
});

test("M1: removed members show as removed, with Let back in", async ({ page }) => {
  const mine: FakeList = { id: "S2", name: "Officers", owner: "Pengybr", role: "owner", showReasons: true, invite: "https://lists.example/l/OFFINVITE123456", joined: true, version: 1,
    entries: [], members: [{ id: "100000000000000002", name: "Leakykeel", role: "member" }, { id: "100000000000000003", name: "Mollybilge", role: "member" }] };
  await fakeNative(page, { windows: [PENGYBR], files: {}, signedIn: true, sharedLists: [mine],
    settings: { ivt_checklist_hidden: "1", ivt_mylist: JSON.stringify({ name: "Officers", sharedId: "S2", entries: [] }) } });
  await page.goto("/");
  await page.click("#lists-manage-btn");
  await page.selectOption("#lm-list", "my");
  await page.locator("#lm-share li", { hasText: "Leakykeel" }).getByRole("button", { name: "Remove" }).click();
  await expect(page.locator("#lm-share b", { hasText: "Removed (can't rejoin with the link)" })).toBeVisible();
  const row = page.locator("#lm-share li", { hasText: "Leakykeel" });
  await expect(row.getByRole("button", { name: "Let back in" })).toBeVisible();
  await row.getByRole("button", { name: "Let back in" }).click();
  await expect(page.locator("#lm-share")).not.toContainText("Leakykeel");
  await expect(page.locator("#lm-share b", { hasText: "Removed (can't" })).toBeHidden();
});
