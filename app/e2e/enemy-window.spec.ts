// The Split layout's enemy window gets its data even if it loads before the main window sends any,
// and its clicks reach the main window. The two pages are joined by a fake native bus.
import { expect, test } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

test("enemy window connects and its clicks count", async ({ browser }) => {
  const ctx = await browser.newContext();
  const store: { state: string | null } = { state: null };
  const enemy = await ctx.newPage();
  const main = await ctx.newPage();
  for (const [page, label] of [[enemy, "enemy"], [main, "main"]] as const) {
    await page.exposeFunction("__native", async (cmd: string, json: string) => {
      if (cmd === "set") { store.state = json; await enemy.evaluate((p) => (window as any).__deliver("damage-state", p), json); return null; }
      if (cmd === "get") return store.state;
      if (cmd === "action") { await main.evaluate((p) => (window as any).__deliver("damage-action-json", p), json); return null; }
      return null;
    });
    await fakeNative(page, { label, windows: [PENGYBR], settings: label === "main" ? { ivt_layout: "split", ivt_dock: "left" } : {} });
    await page.addInitScript(() => {
      const g = window as any;
      const inner = g.__TAURI_INTERNALS__.invoke;
      g.__TAURI_INTERNALS__.invoke = (cmd: string, a: any) =>
        cmd === "set_damage_state" ? g.__native("set", a.json)
        : cmd === "get_damage_state" ? g.__native("get", "")
        : cmd === "enemy_action" ? g.__native("action", a.json)
        : inner(cmd, a);
    });
  }
  await enemy.goto("/enemy.html");
  await expect(enemy.locator("#connecting")).toBeVisible();
  await main.goto("/");
  await main.click("[data-tab=damage]");
  await expect(enemy.locator("#connecting")).toBeHidden();
  const acts = enemy.locator("#card-them .act");
  await acts.nth(1).click();
  await acts.nth(1).click();
  await expect.poll(() => main.evaluate(() => JSON.parse(localStorage.getItem("ivt_damage:pengybr@emerald")!).events.length)).toBe(2);
  await expect(enemy.locator("#card-them .taken .box")).toHaveText("4");
  await ctx.close();
});
