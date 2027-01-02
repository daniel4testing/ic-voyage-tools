// 1.5.4: the Hunt tab keeps time from the log lines' own times, lists gunners seen on a gun,
// suggests names, and has "Segment started now".
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = {
  windows: [PENGYBR],
  files: { [CHAT]: "[20:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_mode: "smh" },
};

test("a segment end read late still times the break from the line; seen gunners and Segment started now", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-13T20:20:00") });
  await fakeNative(page, world);
  await page.goto("/");
  await page.clock.runFor(1500);
  await page.click('.tabs [data-tab="hunt"]');
  // Before the hunt starts (sailing out), a station swap doesn't make a gunner (beta.3)
  await append(page, CHAT, "[20:19:00] Earlybird abandoned a Gunning station.\n");
  await page.clock.runFor(1500);
  await page.fill("#sync-time", "0:10");
  await page.click("#sync-go");
  await expect(page.locator("#hunt-seg")).toHaveText("Segment 1");

  // The game ends the segment at 20:20:12, but the app only reads the line at about 20:20:35.
  await page.clock.runFor(33_000);
  await append(page, CHAT, "[20:20:12] Ye received 619 pieces of eight from treasure recently hauled aboard!\n");
  await page.clock.runFor(1500);
  // The break counter starts at the line: it ends 60 s after 20:20:12 = 20:21:12; it's about 20:20:37–41 now (#18).
  await expect(page.locator("#hunt-phase")).toContainText("break");
  await expect(page.locator("#hunt-left")).toHaveText(/^0:(3[0-6])$/);

  // Gravykeel was aboard before us (no "has come aboard"), but leaves a gun: listed as a gunner.
  await append(page, CHAT, "[20:20:40] Gravykeel abandoned a Gunning station.\n[20:20:41] Gunnerkeel abandoned a Gunning station.\n" +
    "[20:20:42] Pengybr abandoned a Gunning station.\n[20:20:43] Marrowind says, \"hello\"\n[20:20:44] Saltmarsh abandoned a Carpentry station.\n");
  await page.clock.runFor(1500);
  await expect(page.locator("#gunner-list")).toContainText("Gravykeel");
  await expect(page.locator("#gunner-list")).toContainText("Gunnerkeel");
  // You're offered once, at the top, and not ticked: leaving a gun yourself doesn't list you a second time
  await expect(page.locator("#gunner-list > li", { hasText: "Pengybr" })).toHaveText(["Pengybr (you, not paid)"]);
  await expect(page.locator("#gunner-list > li").first().locator("input")).not.toBeChecked();
  await expect(page.locator("#gunner-list")).not.toContainText("Saltmarsh"); // carpenter, not a gunner
  await expect(page.locator("#gunner-list")).not.toContainText("Earlybird"); // only swapped before the hunt
  // Someone who came aboard but hasn't gunned: folded away under "Others aboard", not in the open list (beta.3)
  await append(page, CHAT, "[20:20:45] Newbie has come aboard.\n");
  await page.clock.runFor(1500);
  await expect(page.locator("#gunner-list details.others summary")).toHaveText("Others aboard (1)");
  await expect(page.locator("#gunner-list details.others li", { hasText: "Newbie" })).toBeHidden();
  // Names seen in the log are offered in the "Add a pirate" box.
  await page.focus("#gunner-add");
  const options = await page.locator("#gunner-names option").evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
  expect(options).toEqual(expect.arrayContaining(["Marrowind", "Saltmarsh"]));
  expect(options).not.toContain("Gravykeel"); // already listed above
  await page.fill("#gunner-add", "Marrowind");
  await page.click("#gunner-add-btn");
  await expect(page.locator("#gunner-list")).toContainText("Marrowind");

  // A gunner who leaves the ship drops off the list.
  await append(page, CHAT, "[20:20:50] Gunnerkeel has left the vessel.\n");
  await page.clock.runFor(1500);
  await expect(page.locator("#gunner-list")).not.toContainText("Gunnerkeel");

  // The officer sees the next segment start: one click lines the clock up.
  await page.click("#hunt-started");
  await expect(page.locator("#hunt-seg")).toHaveText("Segment 2");
  await expect(page.locator("#hunt-left")).toHaveText("10:30");
});
