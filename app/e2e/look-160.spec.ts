// 1.6.0 look: no tab scrolls sideways in a narrow docked window (text and controls stay inside their cards).
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const P = "C:\\logs\\Pengybr_emerald_x";
for (const mode of ["pillage", "smh"] as const) {
  test(`nothing is wider than a 340 px window (${mode} mode)`, async ({ page }) => {
    await page.setViewportSize({ width: 340, height: 800 });
    await fakeNative(page, {
      windows: [PENGYBR], signedIn: true,
      files: { [P]: "[19:00:00] Going aboard the Hot Carp...\n" },
      settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": P }), ivt_checklist_hidden: "1", ivt_mode: mode, ivt_layout: "split",
        "ivt_damage:pengybr@emerald": JSON.stringify({ ourShip: "war-frigate", enemyShip: "grand-frigate", enemyName: "Pleasant Angelfish", events: [] }) },
    });
    await page.goto("/");
    await page.waitForTimeout(1200);
    await append(page, P, "[19:01:00] Saltmarshington has come aboard.\n");
    const tabs = await page.locator(".tabs button:visible").allTextContents();
    for (const t of tabs) {
      await page.locator(".tabs button", { hasText: t.trim() }).first().click();
      await page.waitForTimeout(300);
      const wide = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        return { scroll: main.scrollWidth, client: main.clientWidth };
      });
      expect(wide.scroll, `${t} tab scrolls sideways`).toBeLessThanOrEqual(wide.client);
    }
  });
}
