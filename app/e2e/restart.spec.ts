// Restarting the app (e.g. for an update) never counts a battle or a greedy twice.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const P = "C:\\logs\\Pengybr_emerald_x";

test("wins and greedies don't grow across restarts", async ({ page, context }) => {
  const start = "====== 2026/12/9 ======\n[19:00:00] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n";
  await fakeNative(page, { windows: [PENGYBR], files: { [P]: start }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": P }) } });
  await page.goto("/");
  await page.waitForTimeout(1500);
  await append(page, P, "[19:05:00] You intercepted the War Frigate 'Cowardly Lamprey'!\n" +
    "[19:09:00] Marrowind swings a devious blow against Wild Dagger, jarring some treasure loose!\n" +
    "[19:12:45] The victors plundered 86,727 pieces of eight and 28 units of goods from the defeated vessel.\n" +
    "[19:12:45] Ye received 2065 pieces of eight as your initial cut of the booty!\n");
  // The score as shown on the Damage tab
  const score = () => page.evaluate(() => ({ wins: Number(document.getElementById("wins")!.textContent), losses: Number(document.getElementById("losses")!.textContent) }));
  await expect.poll(score).toEqual({ wins: 1, losses: 0 });
  const file = await page.evaluate((p) => (window as any).__files[p], P);

  for (let i = 0; i < 3; i++) {
    // Same saved data, same log file: a restart.
    await page.addInitScript(([p, f]) => { (window as any).__restartFile = [p, f]; }, [P, file]);
    await page.addInitScript(() => { const r = (window as any).__restartFile; if (r) setTimeout(() => { (window as any).__files[r[0]] = r[1]; }); });
    await page.reload();
    await page.evaluate(([p, f]) => { (window as any).__files[p] = f; }, [P, file]);
    await page.waitForTimeout(2500);
    expect(await score()).toEqual({ wins: 1, losses: 0 });
    const greedies = await page.evaluate(() => {
      const p = JSON.parse(localStorage.getItem("ivt_pillage:pengybr@emerald")!);
      return p.battles.reduce((s: number, b: any) => s + Object.values(b.greedies as Record<string, number>).reduce((a, n) => a + n, 0), 0);
    });
    expect(greedies).toBe(1);
  }
});
