// Every Damage-tab button does something, in all three layouts.
// (Catches buttons that lose their code, like Wins/Losses did in 0.7.0.)
import { expect, test } from "@playwright/test";
import { PENGYBR, calls, fakeNative } from "./fake-native";

for (const [layout, width] of [["auto", 720], ["compact", 360], ["split", 360]] as const) {
  test(`damage buttons work in the ${layout} layout`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await fakeNative(page, {
      windows: [PENGYBR],
      settings: { ivt_layout: layout, ivt_dock: "left",
        "ivt_damage:pengybr@emerald": JSON.stringify({ ourShip: "war-frigate", enemyShip: "war-frigate", enemyName: "Slow Lamprey", events: [] }) },
    });
    await page.goto("/");
    await page.click("[data-tab=damage]");
    const click = async (sel: string) => {
      const el = page.locator(sel).first();
      if (!(await el.isVisible())) await page.click("#more-tools > summary");
      await el.click();
    };
    const events = () => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_damage:pengybr@emerald")!).events.length);

    await click('[data-score="wins"][data-delta="1"]');
    await click('[data-score="wins"][data-delta="1"]');
    await click('[data-score="wins"][data-delta="-1"]');
    await click('[data-score="losses"][data-delta="1"]');
    await expect(page.locator("#wins")).toHaveText("1");
    await expect(page.locator("#losses")).toHaveText("1");

    const hit = layout === "compact" ? ".cmp-btn.us" : "#card-us .act";
    const undo = layout === "compact" ? ".cmp-undo.us" : "#card-us .undo";
    await click(hit); await click(hit);
    expect(await events()).toBe(2);
    await click(undo);
    expect(await events()).toBe(1);

    await click("#copy-btn");
    expect(await page.evaluate(() => (window as any).__clipboard)).toContain("Damage - us:");
    // Copy follows the Message choice, like Post to vessel: score only, enemy first.
    await page.selectOption("#post-style", "score");
    await click("#copy-btn");
    expect(await page.evaluate(() => (window as any).__clipboard)).toBe("0-1");

    await click("#reverse-btn");
    expect(await page.evaluate(() => localStorage.getItem("ivt_cards_reversed"))).toBe("1");
    if (layout === "split") {
      await expect.poll(async () => (await calls(page, "dock_to_client")).at(-1)?.side).toBe("right");
    } else {
      await expect(page.locator("#cards2")).toHaveClass(/reversed/);
    }

    await click("#reset-score-btn");
    await expect(page.locator("#wins")).toHaveText("0");
    await click(hit);
    await click("#reset-btn");
    expect(await events()).toBe(0);
  });
}
