// No tab label may be cut short, at any window width (beta 9.7 cut "Warnings" at 100% scaling).
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

for (const width of [280, 300, 320, 360, 437, 520, 720])
  for (const mode of ["pillage", "smh"])
    for (const tab of ["warnings", "settings"])
      test(`tab labels fit at ${width} px (${mode}, ${tab} open)`, async ({ page }) => {
        await page.setViewportSize({ width, height: 700 });
        await fakeNative(page, { windows: [PENGYBR], signedIn: true, files: {}, settings: { ivt_checklist_hidden: "1", ivt_mode: mode } } as any);
        await page.goto("/");
        await page.click(`.tabs [data-tab="${tab}"]`);
        await page.waitForTimeout(150);
        const cut = await page.locator(".tabs button:not([hidden])").evaluateAll((bs) =>
          bs.filter((b) => b.scrollWidth > b.clientWidth + 0.5 || b.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5).map((b) => b.textContent));
        expect(cut).toEqual([]);
      });
