// A ram hurts both ships: one click counts it on both, and undo takes it back from both.
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

const KEY = "ivt_damage:pengybr@emerald";
const start = JSON.stringify({ ourShip: "sloop", enemyShip: "war-frigate", enemyName: "Slow Lamprey", events: [] });
const events = (page: any) => page.evaluate((k: string) => JSON.parse(localStorage.getItem(k)!).events, KEY);

test("one ram click counts on both ships; undo on either removes both", async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 900 }); // both ship cards side by side
  await fakeNative(page, { windows: [PENGYBR], settings: { [KEY]: start, ivt_checklist_hidden: "1", ivt_layout: "auto" } });
  await page.goto("/");
  await page.click('.tabs [data-tab="damage"]');
  const ram = (side: string) => page.locator(`#card-${side} .act.ram`);
  await expect(ram("them")).toHaveAttribute("title", /both ships/);
  const usBefore = await page.locator("#card-us .taken .box").textContent();
  const themBefore = await page.locator("#card-them .taken .box").textContent();
  await ram("them").click();
  await expect.poll(() => events(page)).toHaveLength(2);
  expect((await events(page)).map((e: any) => e.side).sort()).toEqual(["them", "us"]);
  await expect(page.locator("#card-us .taken .box")).not.toHaveText(usBefore!); // our sloop took the frigate's ram
  await expect(page.locator("#card-them .taken .box")).not.toHaveText(themBefore!); // and the frigate took ours
  // Undo from OUR card's ram undo button: the whole ram goes
  await page.locator("#card-us .undo").nth(3).click();
  await expect.poll(() => events(page)).toHaveLength(0);
  await expect(page.locator("#card-us .taken .box")).toHaveText(usBefore!);
  await expect(page.locator("#card-them .taken .box")).toHaveText(themBefore!);
});

test("the compact counter has one Ram button, which counts it on both", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { [KEY]: start, ivt_checklist_hidden: "1", ivt_layout: "compact" } });
  await page.goto("/");
  await page.click('.tabs [data-tab="damage"]');
  await expect(page.locator(".cmp-btn.ram")).toHaveCount(1);
  await expect(page.locator(".cmp-btn.ram")).toHaveText("Ram · counts on both ships");
  await page.locator(".cmp-btn.ram").click();
  await expect.poll(() => events(page)).toHaveLength(2);
});
