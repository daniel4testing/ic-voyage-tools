// 1.7 (#46): docked, the app follows the game instead of staying on top. The minimising and window order are
// native (win::dock in lib.rs); this checks when the app asks for them.
import { expect, test } from "@playwright/test";
import { PENGYBR, calls, fakeNative } from "./fake-native";

test("switching docking off puts 'stays on top' back, once", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_dock: "left", ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await expect.poll(async () => (await calls(page, "dock_to_client")).length).toBeGreaterThan(1);
  expect(await calls(page, "undock")).toHaveLength(0);
  await page.evaluate(() => {
    const s = document.getElementById("dock") as HTMLSelectElement;
    s.value = "off"; s.dispatchEvent(new Event("change"));
  });
  await expect.poll(async () => (await calls(page, "undock")).length).toBe(1);
  const docked = (await calls(page, "dock_to_client")).length;
  await page.waitForTimeout(1000);
  expect(await calls(page, "undock")).toHaveLength(1);
  expect(await calls(page, "dock_to_client")).toHaveLength(docked);
});

test("not docked: the window is left alone", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await page.waitForTimeout(1000);
  expect(await calls(page, "dock_to_client")).toHaveLength(0);
  expect(await calls(page, "undock")).toHaveLength(0);
});
