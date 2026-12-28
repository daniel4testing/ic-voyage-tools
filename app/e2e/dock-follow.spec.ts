// 1.7 (#46): docked, the app follows the game instead of staying on top. The minimising and window order are
// native (win::dock in lib.rs); this checks when the app asks for them.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, calls, fakeNative } from "./fake-native";

/** The window was let go: it isn't on top of other programs any more. */
const free = async (page: Page) => (await calls(page, "dock_to_client")).filter((c: any) => c.pirate === "Nobodyplaysapiratecalledthis").length;

test("switching docking off lets the window go, once", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_dock: "left", ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await expect.poll(async () => (await calls(page, "dock_to_client")).length).toBeGreaterThan(1);
  expect(await calls(page, "undock")).toHaveLength(0);
  await page.evaluate(() => {
    const s = document.getElementById("dock") as HTMLSelectElement;
    s.value = "off"; s.dispatchEvent(new Event("change"));
  });
  await expect.poll(async () => (await calls(page, "undock")).length).toBe(1);
  await expect.poll(() => free(page)).toBe(1);
  const docked = (await calls(page, "dock_to_client")).length;
  await page.waitForTimeout(1000);
  expect(await calls(page, "undock")).toHaveLength(1);
  expect(await calls(page, "dock_to_client")).toHaveLength(docked);
});

test("not docked: a normal window, unless you want it in front", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await page.waitForTimeout(1000);
  expect(await calls(page, "dock_to_client")).toHaveLength(1);
  expect(await free(page)).toBe(1);
  expect(await calls(page, "undock")).toHaveLength(0);
  await page.click('.tabs [data-tab="settings"]');
  await page.getByLabel("Stay in front of other programs").check();
  await expect.poll(async () => (await calls(page, "undock")).length).toBe(1);
  expect(await free(page)).toBe(1);
  // It opens on top, so there's nothing to ask for the next time
  await page.reload();
  await page.waitForTimeout(1000);
  expect(await calls(page, "dock_to_client")).toHaveLength(0);
  await page.click('.tabs [data-tab="settings"]');
  await page.getByLabel("Stay in front of other programs").uncheck();
  await expect.poll(() => free(page)).toBe(1);
  await page.locator("#dock").selectOption("left");
  await expect(page.locator("#on-top-row")).toBeHidden();
});
