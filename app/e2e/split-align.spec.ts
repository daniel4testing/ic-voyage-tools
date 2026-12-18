// Split layout: docked at the same height, the main window's card and the enemy window's card line up
// row for row (Mollellie's feedback, beta 9). The enemy window's strip takes the tabs row's height.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

const state = (enemyName: string | null) => JSON.stringify({ damage: { ourShip: "sloop", enemyShip: "sloop", enemyName, events: [] },
  currentVessel: "Hunting You", statsHidden: { us: true, them: true }, enemySide: "right", pirate: "Pengybr", score: { wins: 2, losses: 1 } });

async function rows(page: Page) {
  return page.evaluate(() => {
    const card = document.querySelector(".ship-card")!;
    return [card, ...card.children].map((e) => `${e.className.split(" ")[0]}@${Math.round(e.getBoundingClientRect().top)}+${Math.round(e.getBoundingClientRect().height)}`);
  });
}

for (const width of [280, 300, 360, 460, 520])
  test(`cards line up at ${width} px`, async ({ browser }) => {
    const out: string[][] = [];
    for (const [path, label] of [["/", "main"], ["/enemy.html", "enemy"]] as const) {
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      await fakeNative(page, { label, windows: [PENGYBR], settings: { ivt_layout: "split", ivt_dock: "left", ivt_checklist_hidden: "1" } });
      await page.addInitScript((s) => { const g = window as any; const inner = g.__TAURI_INTERNALS__.invoke;
        g.__TAURI_INTERNALS__.invoke = (c: string, a: any) => c === "get_damage_state" ? Promise.resolve(s) : inner(c, a); }, state("Pleasant Angelfish"));
      await page.goto(path);
      if (label === "main") await page.click("[data-tab=damage]");
      await page.waitForTimeout(400);
      out.push(await rows(page));
      // Squeezed to 280 px when docked: neither window may scroll sideways
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      if (label === "enemy") await expect(page.locator("#enemy-title")).toHaveText("This pillage: 2 won · 1 lost");
      await page.close();
    }
    expect(out[1]).toEqual(out[0]);
  });
