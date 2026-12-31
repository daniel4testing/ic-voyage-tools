// Crew skills from Yoweb, "While you were away", and Tabs to show.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
// Yoweb's real layout: the skill is the icon's alt text, the rating sits beside it.
const page_ = (rows: [string, string][]) => `<html><body><b>Piracy Skills</b><table><tbody>${rows.map(([n, v]) =>
  `<tr valign="middle"><td><a href="#"><img src="x.png" alt="${n}"></a></td><td><font size="-1"><b>${v.split("/")[0]}</b>/<b>${v.split("/")[1]}</b></font></td></tr>`).join("")}</tbody></table></body></html>`;
const world = {
  windows: [PENGYBR],
  signedIn: true,
  files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" },
  pages: {
    // A real Yoweb layout: Gunning Paragon/Grand-Master, Swordfighting Narrow/Respected, Sailing Ultimate…
    "emerald:Brinehart": readFileSync(new URL("../test/fixtures/yoweb-piracy-skills.html", import.meta.url), "utf8"),
    "emerald:Marrowind": page_([["Gunning", "Paragon/Grand-Master"], ["Swordfighting", "Expert/Master"]]),
  },
};

test("only the ticked skills are shown, for applicants and the crew, and nothing is looked up before", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, "[21:01:00] Brinehart has applied for the posted job.\n[21:01:30] Marrowind has come aboard.\n");
  await page.click('.tabs [data-tab="crew"]');
  await expect(page.locator("#applicant-rows")).toContainText("Brinehart");
  await page.waitForTimeout(3000);
  expect(await calls(page, "fetch_pirate_page")).toHaveLength(0); // no skills ticked: no lookups

  await page.click("#skillpick summary");
  await page.locator("#skill-chips label", { hasText: "Gunning" }).click();
  await expect(page.locator("#skill-summary")).toHaveText("Gunning");
  await expect(page.locator("#applicant-rows .rate")).toHaveText("GunGrand-Master", { timeout: 8000 });
  await expect(page.locator("#crew-rows .rate")).toHaveText("GunGrand-Master", { timeout: 8000 });
  // Sailing (Ultimate) is on Brinehart's page but not ticked: not shown.
  await expect(page.locator("#applicant-rows")).not.toContainText("Ultimate");
  // Once a day: no second lookup for the same pirate.
  await page.locator("#skill-chips label", { hasText: "Swordfighting" }).click();
  await expect(page.locator("#applicant-rows .rate")).toHaveText(["GunGrand-Master", "SFRespected"]);
  expect((await calls(page, "fetch_pirate_page")).length).toBe(2);
  // Boarding moves them from applicants to the crew.
  await append(page, CHAT, "[21:02:00] Brinehart has come aboard.\n");
  await expect(page.locator("#applicants-wrap")).toBeHidden();
  await expect(page.locator("#crew-rows")).toContainText("Brinehart");
});

test("'While you were away' lists what happened while you were idle", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, world);
  await page.goto("/");
  await page.clock.runFor(1500);
  await page.evaluate(() => { (window as any).__idle = 400; });
  await page.clock.runFor(21_000);
  await append(page, CHAT, '[21:10:00] Tangbarrel tells ye, "are you running the 8pm pilly?"\n[21:11:00] Quillfin has applied for the posted job.\n');
  await page.clock.runFor(1500);
  await expect(page.locator("#away")).toBeHidden(); // still away
  await page.evaluate(() => { (window as any).__idle = 2; });
  await page.clock.runFor(21_000);
  await expect(page.locator("#away")).toBeVisible();
  await expect(page.locator("#away-list")).toContainText("Tangbarrel: are you running the 8pm pilly?");
  await expect(page.locator("#away-list")).toContainText("Quillfin applied for the job");
  await page.click("#away-ok");
  await expect(page.locator("#away")).toBeHidden();
});

test("Tabs to show hides unused tabs", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await page.locator('[data-showtab="damage"]').uncheck();
  await page.locator('[data-showtab="crew"]').uncheck();
  await expect(page.locator('.tabs [data-tab="damage"]')).toBeHidden();
  await expect(page.locator('.tabs [data-tab="crew"]')).toBeHidden();
  await expect(page.locator('.tabs [data-tab="pillage"]')).toBeVisible();
  await page.reload();
  await expect(page.locator('.tabs [data-tab="damage"]')).toBeHidden();
});
