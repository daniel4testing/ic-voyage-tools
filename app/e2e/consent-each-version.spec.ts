// 1.5.3: the "Sending chat to your Discord" note shows for any new choice (not only the logoff
// warning), and again after an update. The fake app version is 1.0.0.
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

const world = { windows: [PENGYBR], signedIn: true, settings: { ivt_checklist_hidden: "1" } };
const saved = (page: any) => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_forward") ?? "{}"));

for (const box of ["#fw-puzzle", "#fw-logoff"]) {
  test(`ticking ${box} first shows the note; cancelling unticks it`, async ({ page }) => {
    await fakeNative(page, world);
    await page.goto("/");
    await page.click('.tabs [data-tab="settings"]');
    await page.check(box);
    await expect(page.locator("#consent")).toBeVisible();
    await page.click("#consent-no");
    await expect(page.locator(box)).not.toBeChecked();
  });
}

test("idle: untick then tick again shows the note", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await page.uncheck("#fw-idle"); // unticking never asks
  await expect(page.locator("#consent")).toBeHidden();
  await page.check("#fw-idle");
  await expect(page.locator("#consent")).toBeVisible();
  await page.click("#consent-yes");
  expect((await saved(page)).consentVersion).toBe("1.0.0");
});

test("once agreed in this version, new choices don't ask again", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await page.check("#fw-puzzle");
  await page.click("#consent-yes");
  await page.check("#fw-logoff");
  await page.selectOption("#fw-what", "tells");
  await expect(page.locator("#consent")).toBeHidden();
  const s = await saved(page);
  expect([s.whenPuzzle, s.logoffWarning, s.what]).toEqual([true, true, "tells"]);
});

test("agreed in an older version: the next new choice asks again, settings stay as they were", async ({ page }) => {
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_forward: JSON.stringify({ consent: 1, consentVersion: "0.9.0", what: "tells", channels: [], words: [], whenIdle: true, whenPuzzle: false, logoffWarning: false }) } });
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#consent")).toBeHidden(); // nothing asked just for opening the app
  await page.check("#fw-puzzle");
  await expect(page.locator("#consent")).toBeVisible();
  await page.click("#consent-yes");
  expect((await saved(page)).consentVersion).toBe("1.0.0");
});

test("an older agreement without a version (before 1.5.3) asks again on the next new choice", async ({ page }) => {
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_forward: JSON.stringify({ consent: 1, what: "tells", channels: [], words: [], whenIdle: true, whenPuzzle: false, logoffWarning: false }) } });
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await page.check("#fw-logoff");
  await expect(page.locator("#consent")).toBeVisible();
});
