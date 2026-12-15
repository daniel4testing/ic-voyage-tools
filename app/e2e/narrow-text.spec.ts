// Narrow windows (docked, or 125-150% Windows scaling): button labels stay on one line and the
// "Post to vessel chat" choice is never cut short.
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

for (const width of [280, 300, 320, 340, 360, 380, 420])
  for (const layout of ["compact", "split"])
    test(`damage buttons and post choice fit at ${width} px (${layout})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await fakeNative(page, { windows: [PENGYBR], signedIn: true, files: {}, settings: { ivt_checklist_hidden: "1", ivt_layout: layout } } as any);
      await page.goto("/");
      await page.click('.tabs [data-tab="damage"]');
      await page.waitForTimeout(200);
      const r = await page.evaluate(() => {
        const btns = [...document.querySelectorAll<HTMLElement>(".cmp-btn:not([data-key])")].filter((b) => b.offsetParent);
        const twoLines = btns.filter((b) => b.getBoundingClientRect().height > 48).map((b) => b.textContent);
        const sel = document.querySelector<HTMLSelectElement>("#post-mode")!;
        const probe = document.createElement("span");
        probe.textContent = sel.selectedOptions[0].textContent;
        probe.style.cssText = `position:absolute;white-space:nowrap;font:${getComputedStyle(sel).font}`;
        document.body.append(probe);
        const fits = probe.getBoundingClientRect().width + 26 <= sel.getBoundingClientRect().width;
        probe.remove();
        return { twoLines, postChoiceFits: fits };
      });
      expect(r).toEqual({ twoLines: [], postChoiceFits: true });
    });
