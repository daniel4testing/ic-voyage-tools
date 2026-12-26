// 1.7: moving the tabs around (issue #41).
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, fakeNative, toMode } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = (settings: Record<string, string> = {}) => ({
  windows: [PENGYBR],
  files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n[19:00:05] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ...settings },
});
const tab = (page: Page, name: string) => page.locator(`.tabs [data-tab="${name}"]`);
const order = (page: Page) => page.locator(".tabs [data-tab]:not([hidden])").evaluateAll((b) => b.map((x) => (x as HTMLElement).dataset.tab).join(" "));
const saved = (page: Page) => page.evaluate(() => localStorage.getItem("ivt_tab_order"));
const USUAL = "warnings pillage damage crew settings";

/** Picks a tab up and holds it just past the middle of another one. */
async function hold(page: Page, name: string, over: string) {
  const from = (await tab(page, name).boundingBox())!, to = (await tab(page, over).boundingBox())!;
  const y = from.y + from.height / 2, x = from.x + from.width / 2, past = to.x > from.x ? 4 : -4;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2 + past, y, { steps: 12 });
}
const dragTo = async (page: Page, name: string, over: string) => { await hold(page, name, over); await page.mouse.up(); };

for (const width of [280, 360, 720])
  test(`drag tabs both ways, and the order is kept (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await fakeNative(page, world());
    await page.goto("/");
    await dragTo(page, "crew", "warnings");
    expect(await order(page)).toBe("crew warnings pillage damage settings");
    await expect(tab(page, "warnings")).toHaveAttribute("aria-selected", "true"); // dropping a tab doesn't open it
    await dragTo(page, "warnings", "settings");
    expect(await order(page)).toBe("crew pillage damage settings warnings");
    await tab(page, "damage").click(); // and clicking still works
    await expect(tab(page, "damage")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tab-damage")).toBeVisible();
    await page.reload();
    expect(await order(page)).toBe("crew pillage damage settings warnings");
  });

test("a small wobble is still a click, and Escape puts a tab back", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  const b = (await tab(page, "crew").boundingBox())!;
  await page.mouse.move(b.x + 20, b.y + 10);
  await page.mouse.down();
  await page.mouse.move(b.x + 24, b.y + 12);
  await page.mouse.up();
  await expect(tab(page, "crew")).toHaveAttribute("aria-selected", "true");
  await hold(page, "crew", "warnings");
  expect(await order(page)).toBe("crew warnings pillage damage settings");
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect(await order(page)).toBe(USUAL);
  expect(await saved(page)).toBeNull();
});

test("Ctrl+Shift+arrows move the selected tab, and it stops at the ends", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  await tab(page, "damage").focus();
  await page.keyboard.press("Control+Shift+ArrowLeft");
  expect(await order(page)).toBe("warnings damage pillage crew settings");
  await expect(tab(page, "damage")).toBeFocused();
  for (let i = 0; i < 6; i++) await page.keyboard.press("Control+Shift+ArrowRight");
  expect(await order(page)).toBe("warnings pillage crew settings damage");
});

test("moved tabs still open by themselves, by name", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, world());
  await page.goto("/");
  await page.clock.runFor(1500);
  await dragTo(page, "damage", "warnings");
  await dragTo(page, "pillage", "settings");
  expect(await order(page)).toBe("damage warnings crew settings pillage");
  await append(page, CHAT, "[19:05:00] You intercepted the War Frigate 'Slow Lamprey'!\n");
  await page.clock.runFor(1500);
  await expect(tab(page, "damage")).toHaveAttribute("aria-selected", "true");
  await append(page, CHAT, "[19:08:00] Hot Carp has grappled Slow Lamprey. A melee breaks out between the crews!\n");
  await page.clock.runFor(11_500);
  await expect(tab(page, "pillage")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#tab-pillage")).toBeVisible();
});

test("hidden tabs come back in their own place", async ({ page }) => {
  await fakeNative(page, world({ ivt_tab_order: JSON.stringify(["crew", "hunt", "settings", "damage", "warnings", "pillage"]) }));
  await page.goto("/");
  expect(await order(page)).toBe("crew settings damage warnings pillage");
  await tab(page, "settings").click();
  await page.locator('[data-showtab="damage"]').uncheck();
  await dragTo(page, "warnings", "crew");
  expect(await order(page)).toBe("warnings crew settings pillage");
  await page.locator('[data-showtab="damage"]').check();
  expect(await order(page)).toBe("warnings crew settings damage pillage");
  await toMode(page, "smh");
  expect(await order(page)).toBe("warnings crew hunt kraken settings");
  await expect(tab(page, "hunt")).toHaveAttribute("aria-selected", "true");
});

test("Reset tab order, and a broken saved order", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await fakeNative(page, world({ ivt_tab_order: "{broken" }));
  await page.goto("/");
  expect(await order(page)).toBe(USUAL);
  await dragTo(page, "settings", "warnings");
  await tab(page, "settings").click();
  await expect(page.getByText("Drag a tab left or right to move it.")).toBeVisible(); // even with tips off
  await page.click("#tab-order-reset");
  expect(await order(page)).toBe(USUAL);
  await expect(page.locator("#tab-order-msg")).toHaveText("Tabs are back in their usual order.");
  await expect(tab(page, "settings")).toHaveAttribute("aria-selected", "true");
  await dragTo(page, "crew", "warnings");
  await expect(page.locator("#tab-order-msg")).toHaveText(""); // no longer true
  await page.click("#tab-order-reset");
  await page.reload();
  expect(await order(page)).toBe(USUAL);
  expect(errors).toEqual([]);
});
