// 1.6.0: paying gunners by hand (copy each /pay; a hand payment counts at once and is never paid again)
// and the hunt's pay report (copy, or post to vessel chat).
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative, tickGunner } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = {
  windows: [PENGYBR],
  files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_mode: "smh" },
};

async function segmentEnds(page: Page, gunners = ["Blinkbarrel", "Jackabilge"]) {
  await page.clock.install({ time: new Date(2026, 11, 29, 12, 0, 0) }); // far from the times in the log: near them, the app goes by the log
  await fakeNative(page, world);
  await page.goto("/");
  await page.clock.runFor(1500);
  await append(page, CHAT, gunners.map((g) => `[21:02:00] ${g} has come aboard.\n`).join(""));
  await page.clock.runFor(1500);
  await page.click('.tabs [data-tab="hunt"]');
  await page.fill("#sync-time", "0:20");
  await page.click("#sync-go");
  for (const g of gunners) await tickGunner(page, g);
  await page.fill("#gunner-amount", "7,000");
  await page.locator("#gunner-amount").blur();
  await page.clock.runFor(21_000);
  await expect(page.locator("#paycard-title")).toHaveText("Segment 1 ended");
}

test("the pay card lists each /pay to copy; a hand payment counts at once and is never paid again", async ({ page }) => {
  await segmentEnds(page);
  await page.click("#paycard-cmds-box > summary");
  const cmds = page.locator("#paycard-cmds li code");
  await expect(cmds).toHaveText(["/pay Blinkbarrel 7000", "/pay Jackabilge 7000"]);
  await page.locator("#paycard-cmds li", { hasText: "Jackabilge" }).getByRole("button", { name: "Copy" }).click();
  expect(await page.evaluate(() => (window as any).__clipboard)).toBe("/pay Jackabilge 7000");
  await expect(page.locator("#paycard-status")).toContainText("Copied /pay Jackabilge 7000");

  // Paid by hand in the game: Jackabilge drops off the card and is counted in the hunt
  await append(page, CHAT, "[21:03:00] Success: 7,000 pieces of eight sent to Jackabilge.\n");
  await page.clock.runFor(1500);
  await expect(cmds).toHaveText(["/pay Blinkbarrel 7000"]);
  await expect(page.locator("#paycard-who")).toHaveText("Pay Blinkbarrel 7,000 each (7,000 PoE).");

  // Pay for the rest only types Blinkbarrel's /pay: Jackabilge is never paid twice
  await page.click("#paycard-pay");
  await expect.poll(async () => (await calls(page, "game_command")).length).toBe(1);
  await append(page, CHAT, "[21:03:05] Success: 7,000 pieces of eight sent to Blinkbarrel.\n");
  await page.clock.runFor(1500);
  expect((await calls(page, "game_command")).map((c: any) => c.command)).toEqual([{ kind: "pay", pirate: "Blinkbarrel", amount: 7000 }]);
  await expect(page.locator("#hunt-log")).toContainText("Segment 1: paid Jackabilge, Blinkbarrel 7,000 each");
  await expect(page.locator("#hunt-paycard")).toBeHidden();
});

test("paying everyone by hand closes the card with nothing typed", async ({ page }) => {
  await segmentEnds(page);
  await append(page, CHAT, "[21:03:00] Success: 7,000 pieces of eight sent to Blinkbarrel.\n[21:03:04] Success: 7,000 pieces of eight sent to Jackabilge.\n");
  await page.clock.runFor(1500);
  await expect(page.locator("#hunt-paycard")).toBeHidden();
  await expect(page.locator("#hunt-log")).toContainText("Segment 1: paid Blinkbarrel, Jackabilge 7,000 each");
  expect(await calls(page, "game_command")).toHaveLength(0);
});

test("a different amount paid by hand isn't taken as the gunner pay", async ({ page }) => {
  await segmentEnds(page);
  await append(page, CHAT, "[21:03:00] Success: 2,000 pieces of eight sent to Jackabilge.\n");
  await page.clock.runFor(1500);
  await expect(page.locator("#paycard-who")).toHaveText("Pay Blinkbarrel, Jackabilge 7,000 each (14,000 PoE).");
});

test("the pay report: copy it, or post it to vessel chat", async ({ page }) => {
  await segmentEnds(page);
  await append(page, CHAT, "[21:03:00] Success: 7,000 pieces of eight sent to Blinkbarrel.\n[21:03:04] Success: 7,000 pieces of eight sent to Jackabilge.\n");
  await page.clock.runFor(1500);
  await page.click("#hunt-report-copy");
  expect(await page.evaluate(() => (window as any).__clipboard)).toBe("Gunner pay so far (1 segment): Blinkbarrel 7,000, Jackabilge 7,000, total 14,000 PoE");
  await page.click("#hunt-report-post");
  await expect.poll(async () => (await calls(page, "game_command")).length).toBe(1);
  expect((await calls(page, "game_command"))[0].command).toEqual({ kind: "vessel", text: "Gunner pay so far (1 segment): Blinkbarrel 7,000, Jackabilge 7,000, total 14,000 PoE" });
});

test("a long pay report is copied one chat line at a time", async ({ page }) => {
  const gunners = Array.from("abcdefghij", (c) => `Gunner${c}name`);
  await page.setViewportSize({ width: 280, height: 900 });
  await segmentEnds(page, gunners);
  await append(page, CHAT, gunners.map((g) => `[21:03:00] Success: 7,000 pieces of eight sent to ${g}.\n`).join(""));
  await page.clock.runFor(1500);
  await page.click("#hunt-report-copy");
  const rows = page.locator("#hunt-lines-list li");
  await expect(page.locator("#hunt-report-status")).toContainText("Line 1 of ");
  const count = await rows.count();
  expect(count).toBeGreaterThan(1);
  const clip = () => page.evaluate(() => (window as any).__clipboard as string);
  const got = [await clip()]; // Copy report already took line 1
  for (let i = 1; i < count; i++) {
    await rows.nth(i).locator("button").click();
    await expect(rows.nth(i).locator("button")).toHaveText("Copied");
    got.push(await clip());
  }
  for (const line of got) { expect(line.length).toBeLessThanOrEqual(120); expect(line).not.toContain("\n"); }
  expect(got.join(", ")).toBe(`Gunner pay so far (1 segment): ${gunners.map((g) => `${g} 7,000`).join(", ")}, total 70,000 PoE`);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(280);
  await page.locator("#hunt-lines").scrollIntoViewIfNeeded();
  await page.click("#hunt-lines-hide");
  await expect(page.locator("#hunt-lines")).toBeHidden();
});
