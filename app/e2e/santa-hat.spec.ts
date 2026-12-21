// 1.6.5: Barney wears a Santa hat from Dec 15 to Jan 6; the hat is a layer on top of him, not a change to him.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

const open = async (page: Page, when: string, extra: Record<string, string> = {}) => {
  await page.clock.setFixedTime(new Date(when));
  await fakeNative(page, { windows: [PENGYBR], signedIn: true, settings: { ivt_checklist_hidden: "1", ...extra } });
  await page.goto("/");
};

test("in December Barney wears the hat and the pom-pom swings", async ({ page }) => {
  await open(page, "2026-12-21T12:00:00");
  await expect(page.locator("body")).toHaveClass(/bn-santa/);
  await expect(page.locator("header.bar .bn-hat")).toBeVisible();
  await expect(page.locator("header.bar .barney")).toBeVisible();
  const anim = await page.locator(".bn-hat .bn-hat-tip").evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe("bn-hat-swing");
});

test("the hat is still on Jan 6 and gone on Jan 7", async ({ page }) => {
  await open(page, "2027-01-06T23:00:00");
  await expect(page.locator("header.bar .bn-hat")).toBeVisible();
  await page.clock.setFixedTime(new Date("2027-01-07T09:00:00"));
  await page.reload();
  await expect(page.locator("header.bar .bn-hat")).toBeHidden();
  await expect(page.locator("header.bar .barney")).toBeVisible();
});

test("outside the season there's no hat and Barney is his usual size", async ({ page }) => {
  await open(page, "2027-03-10T12:00:00");
  await expect(page.locator("header.bar .bn-hat")).toBeHidden();
  const t = await page.locator("header.bar .barney-wrap").evaluate((el) => getComputedStyle(el).transform);
  expect(t).toBe("none");
});

test("with Animate Barney off the hat stays on but the pom-pom doesn't swing", async ({ page }) => {
  await open(page, "2026-12-24T12:00:00");
  await page.click("[data-tab=settings]");
  const box = page.locator("#animate-barney");
  if (await box.isChecked()) await box.uncheck();
  await expect(page.locator("header.bar .bn-hat")).toBeVisible();
  const anim = await page.locator(".bn-hat .bn-hat-tip").evaluate((el) => getComputedStyle(el).animationName);
  expect(anim).toBe("none");
});
