// The damage numbers are the one thing officers read mid-fight: the widest realistic value must never be cut,
// in any window width the app docks at, in both the compact and the split layout.
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

const P = "C:\\logs\\Pengybr_emerald_x";
const WORST = ["99 / 99", "99.5 / 99.5", "99 shots"];
for (const width of [280, 300, 340, 362, 420, 520])
  test(`damage numbers fit at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await fakeNative(page, { windows: [PENGYBR], signedIn: true, files: { [P]: "[19:00:00] Going aboard the Hot Carp...\n" },
      settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": P }), ivt_checklist_hidden: "1", ivt_layout: "compact",
        "ivt_damage:pengybr@emerald": JSON.stringify({ ourShip: "war-frigate", enemyShip: "grand-frigate", enemyName: "Pleasant Angelfish", events: [] }) } });
    await page.goto("/");
    await page.locator(".tabs button", { hasText: "Damage" }).click();
    await page.waitForTimeout(500);
    for (const text of WORST) {
      const cut = await page.evaluate((t) => Array.from(document.querySelectorAll<HTMLElement>(".cmp-line")).map((l) => {
        l.firstChild!.textContent = t;
        const r = l.getBoundingClientRect(), col = l.closest(".cmp-col")!.getBoundingClientRect();
        return { t, over: l.scrollWidth > l.clientWidth + 0.5, outside: r.right > col.right, size: parseFloat(getComputedStyle(l).fontSize) };
      }), text);
      for (const c of cut) {
        expect(c.over, `"${text}" is cut at ${width} px`).toBe(false);
        expect(c.outside, `"${text}" leaves the card at ${width} px`).toBe(false);
        expect(c.size, `"${text}" too small at ${width} px`).toBeGreaterThanOrEqual(16);
      }
    }
  });

// Split view: the full ship cards show "Shots taken 99.5" and "Maxed at 99.5".
for (const width of [280, 362, 420])
  test(`split view ship cards fit 99.5 at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await fakeNative(page, { windows: [PENGYBR], signedIn: true, files: { [P]: "x\n" },
      settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": P }), ivt_checklist_hidden: "1", ivt_layout: "split",
        "ivt_damage:pengybr@emerald": JSON.stringify({ ourShip: "war-frigate", enemyShip: "grand-frigate", enemyName: "Pleasant Angelfish", events: [] }) } });
    await page.goto("/");
    await page.locator(".tabs button", { hasText: "Damage" }).click();
    await page.waitForTimeout(500);
    const res = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>(".ship-card .taken")).filter((t) => t.offsetParent).map((t) => {
      for (const b of Array.from(t.querySelectorAll("b"))) b.textContent = "99.5";
      const card = t.closest(".ship-card")!.getBoundingClientRect();
      return Array.from(t.querySelectorAll<HTMLElement>("span, b")).every((e) => e.getBoundingClientRect().right <= card.right + 0.5 && e.scrollWidth <= e.clientWidth + 0.5);
    }));
    expect(res.length, "no ship cards shown").toBeGreaterThan(0);
    for (const ok of res) expect(ok, `"99.5" is cut in a ship card at ${width} px`).toBe(true);
  });
