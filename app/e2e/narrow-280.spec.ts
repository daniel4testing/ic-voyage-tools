// Docked windows can be squeezed to 280 px wide: nothing may spill past the window edge on any tab.
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";
for (const layout of ["compact", "split"]) for (const mode of ["pillage", "smh"])
test(`nothing spills at 280 px (${layout}, ${mode})`, async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 900 });
  await fakeNative(page, { windows: [PENGYBR], signedIn: true, files: { "C:\\l\\x": "" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": "C:\\l\\x" }), ivt_checklist_hidden: "1", ivt_layout: layout, ivt_mode: mode } } as any);
  await page.goto("/"); await page.waitForTimeout(400);
  const tabs = await page.locator(".tabs [data-tab]").evaluateAll((b) => b.map((x) => (x as HTMLElement).dataset.tab!));
  for (const t of tabs) { if (!(await page.locator(`.tabs [data-tab="${t}"]`).isVisible())) continue;
    await page.click(`.tabs [data-tab="${t}"]`); await page.waitForTimeout(150);
    const r = await page.evaluate(() => {
      const W = document.documentElement.clientWidth;
      const bad = [...document.querySelectorAll("body *")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && (e as HTMLElement).offsetParent !== null && b.right > W + 0.5; })
        .filter((e) => !e.parentElement || e.parentElement.getBoundingClientRect().right <= W + 0.5)
        .slice(0, 6).map((e) => `${e.tagName}#${e.id}.${String((e as HTMLElement).className).slice(0, 30)} r=${Math.round(e.getBoundingClientRect().right)}`);
      return { sw: document.documentElement.scrollWidth, W, bad };
    });
    expect({ tab: t, ...r }).toEqual({ tab: t, sw: 280, W: 280, bad: [] });
  }
});
