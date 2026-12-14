// Narrow docked window: the pirate name is never cut in the header, and the blocklist buttons are one tidy row.
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";
const P = "C:\\logs\\Pengybr_emerald_x";
const LONG = "Puzzle Pirates - Saltmarshington on the Emerald ocean";
for (const width of [300, 340, 362, 420, 520])
  for (const [win, name] of [[PENGYBR, "Pengybr"], [LONG, "Saltmarshington"]] as const)
    test(`header and list buttons at ${width} px (${name})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await fakeNative(page, { windows: [win], signedIn: true, files: { [P]: "x\n" },
        settings: { ivt_log_paths: JSON.stringify({ [`${name.toLowerCase()}@emerald`]: P }), ivt_checklist_hidden: "1" } });
      await page.goto("/");
      await expect(page.locator("#who")).toHaveText(name);
      const who = await page.locator("#who").evaluate((e) => ({ cut: e.scrollWidth > e.clientWidth + 0.5, right: e.getBoundingClientRect().right }));
      expect(who.cut, `pirate name cut at ${width} px`).toBe(false);
      const bar = await page.locator("header.bar").evaluate((e) => e.scrollWidth <= e.clientWidth + 0.5);
      expect(bar, "header scrolls sideways").toBe(true);
      const btns = await page.locator(".list-actions button").evaluateAll((bs) => bs.map((b) => {
        const r = b.getBoundingClientRect(); return { t: b.textContent, w: Math.round(r.width), sw: b.scrollWidth, top: Math.round(r.top), h: Math.round(r.height), cut: b.scrollWidth > b.clientWidth + 0.5 };
      }));
      for (const b of btns) expect(b.cut, `a list button label is cut at ${width} px: ${JSON.stringify(btns)}`).toBe(false);
      if (width >= 340) {
        expect(new Set(btns.map((b) => b.top)).size, "list buttons not on one line").toBe(1);
        expect(new Set(btns.map((b) => b.h)).size, "list buttons not the same height").toBe(1);
      }
    });
