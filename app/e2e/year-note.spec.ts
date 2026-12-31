// "Barney has plans for your 2027" on the Warnings tab: once, before the other cards, never over a warning or for somebody new.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = (settings: Record<string, string> = {}, extra: Record<string, unknown> = {}) => ({
  windows: [PENGYBR], files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_year_note_2027: "", ...settings }, ...extra });

test("it comes before what's new and the coffee note, and Got it puts it away for good", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 31, 21, 5));
  await fakeNative(page, world({ ivt_new_18: "", ivt_new_20: "", ivt_coffee: JSON.stringify({ firstRun: 1, nextAt: 2, shown: 0, off: false }) }));
  await page.setViewportSize({ width: 360, height: 720 });
  await page.goto("/");
  await page.click("[data-tab=warnings]");
  await expect(page.locator("#year-note")).toBeVisible();
  await expect(page.locator("#year-note")).toContainText("open Options, then General");
  await expect(page.locator("#new20")).toBeHidden();
  await expect(page.locator("#coffee-card")).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.SHOT) await page.locator("#year-note").screenshot({ path: process.env.SHOT });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace(".png", " in the window.png") });
  await page.click("#year-note-close");
  await expect(page.locator("#year-note")).toBeHidden();
  await expect(page.locator("#new20")).toBeVisible();
  await page.reload();
  await expect(page.locator("#new20")).toBeVisible();
  await expect(page.locator("#year-note")).toBeHidden();
  expect((await calls(page, "read_duty_reports")).length).toBe(0);
});

test("not over a warning", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 31, 21, 5));
  await fakeNative(page, world({}, { blocklist: [{ pirate: "Blackjackal", reason: "Test", ocean: "emerald" }] }));
  await page.goto("/");
  await page.click("[data-tab=warnings]");
  await expect(page.locator("#year-note")).toBeVisible();
  await page.waitForTimeout(1200); // the log is read up to here first
  await append(page, CHAT, "[21:06:00] Blackjackal has come aboard.\n");
  await expect(page.locator("#alerts")).toContainText("Blackjackal");
  await expect(page.locator("#year-note")).toBeHidden();
});

test("not for somebody still getting started, nor in December 2027", async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 31, 21, 5));
  await fakeNative(page, { settings: { ivt_year_note_2027: "" } });
  await page.goto("/");
  await expect(page.locator("#checklist")).toBeVisible();
  await expect(page.locator("#year-note")).toBeHidden();
  await page.evaluate((c) => { localStorage.setItem("ivt_log_paths", JSON.stringify({ "pengybr@emerald": c })); localStorage.setItem("ivt_checklist_hidden", "1"); }, CHAT);
  await page.clock.setFixedTime(new Date(2027, 11, 2));
  await page.reload();
  await page.waitForTimeout(500);
  await expect(page.locator("#year-note")).toBeHidden();
});
