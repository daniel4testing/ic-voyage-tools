// 1.5.5: a Purser Pete in the middle of a break no longer pushes the Hunt clock late.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
test("Pete mid-break is ignored; Pete at the end starts the 1:00 break at Manifest checked", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-13T20:20:00") });
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: "[20:00:00] Going aboard the Hot Carp...\n" },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_mode: "smh" } });
  await page.goto("/");
  await page.clock.runFor(1500);
  await page.click('.tabs [data-tab="hunt"]');
  await page.fill("#sync-time", "0:10");
  await page.click("#sync-go");
  // Segment 1 ends at 20:20:12 with treasure; Pete turns up 34 s into the break.
  await page.clock.runFor(10_500);
  await append(page, CHAT, "[20:20:12] Ye received 619 pieces of eight from treasure recently hauled aboard!\n");
  await page.clock.runFor(34_000);
  await append(page, CHAT, "[20:20:46] The purser is checking a manifest. Stand by.\n");
  await page.clock.runFor(1_000);
  await expect(page.locator("#hunt-phase")).toContainText("break"); // not held for Pete
  // Break ends 74 s after 20:20:12 = 20:21:26; it's about 20:20:47 now.
  await expect(page.locator("#hunt-left")).toHaveText(/^0:(3[3-9]|40)$/); // the page clock also runs on its own a little
  await append(page, CHAT, "[20:21:02] Manifest checked.\n");
  await page.clock.runFor(1_000);
  await expect(page.locator("#hunt-left")).toHaveText(/^0:(3[0-9])$/); // still counting down, no Pete hold added

  // Next segment: Pete comes with the end, manifest 15 s later starts the 1:00 break.
  await page.clock.runFor(26_000 + 630_000 - 1_000); // to just before segment 2's end (20:31:56)
  await append(page, CHAT, "[20:31:55] The purser is checking a manifest. Stand by.\n[20:31:56] Ye received 500 pieces of eight from treasure recently hauled aboard!\n");
  await page.clock.runFor(5_000);
  await expect(page.locator("#hunt-phase")).toContainText(/Pete|purser/i);
  await page.clock.runFor(10_000);
  await append(page, CHAT, "[20:32:10] Manifest checked.\n");
  await page.clock.runFor(1_000);
  await expect(page.locator("#hunt-phase")).toContainText("break");
  await expect(page.locator("#hunt-phase")).not.toContainText("duty report"); // no report after Pete
});
