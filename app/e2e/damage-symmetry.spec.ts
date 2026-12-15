// The two compact damage cards line up row for row, whatever the names (feedback from Mollellie, beta 9).
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

const P = "C:\\logs\\Pengybr_emerald_x";
for (const [width, enemyName] of [[300, "Pleasant Angelfish"], [370, "Pleasant Angelfish"], [370, "Bo"], [520, "The Extremely Long Shipname Indeed"]] as const)
  test(`cards mirror each other at ${width} px, enemy "${enemyName}"`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await fakeNative(page, { windows: [PENGYBR], signedIn: true, files: { [P]: "[19:00:00] Going aboard the Hot Carp...\n" },
      settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": P }), ivt_checklist_hidden: "1", ivt_layout: "compact",
        "ivt_damage:pengybr@emerald": JSON.stringify({ ourShip: "war-frigate", enemyShip: "grand-frigate", enemyName, events: [] }) } });
    await page.goto("/");
    await page.locator(".tabs button", { hasText: "Damage" }).click();
    await page.waitForTimeout(500);
    for (const part of [".role", ".pick-btn", ".cmp-thumb", ".cmp-name", ".cmp-line", ".bar"]) {
      const [us, them] = await page.locator(`.cmp-col ${part}`).evaluateAll((els) => els.map((e) => {
        const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
        return { top: Math.round(r.top), height: Math.round(r.height), font: cs.fontSize, style: cs.fontStyle, left: Math.round(r.left - e.closest(".cmp-col")!.getBoundingClientRect().left) };
      }));
      if (part === ".cmp-name") { delete (us as any).style; delete (them as any).style; } // "Not aboard" is italic, a real name upright
      expect(us, `${part} lines up`).toEqual(them);
    }
  });
