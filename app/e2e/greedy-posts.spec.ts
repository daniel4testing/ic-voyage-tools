// 1.6.0: greedy chat messages. After a battle, only that battle's greedies go out automatically;
// the pillage total is on its own button. Both can be posted or copied by hand, with auto-post off too.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const start = "[00:00:00] Going aboard the Hot Carp...\n[00:00:05] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n";
const g = (t: string, who: string, n: number) => Array.from({ length: n }, () => `[${t}] ${who} swings a devious blow against Wild Dagger, jarring some treasure loose!\n`).join("");
const won = (t: string) => `[${t}] The victors plundered 50,000 pieces of eight and 10 units of goods from the defeated vessel.\n[${t}] Ye received 1000 pieces of eight as your initial cut of the booty!\n`;
const twoBattles = "[00:05:00] You intercepted the War Frigate 'One'!\n" + g("00:06:00", "Starrybilge", 5) + won("00:08:00") +
  "[00:15:00] You intercepted the War Frigate 'Three'!\n" + g("00:16:00", "Starrybilge", 2) + g("00:16:30", "Mollybilge", 3) + won("00:18:00");
const typed = async (page: import("@playwright/test").Page) =>
  (await calls(page, "game_command")).filter((c: any) => c.command.kind === "vessel").map((c: any) => c.command.text);

test("automatic: only this battle's greedies, never the total", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: start },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_greedy_post: "auto" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, twoBattles);
  await expect.poll(() => typed(page), { timeout: 15000 }).toContain("Greedies this battle: Mollybilge 3, Starrybilge 2");
  await page.waitForTimeout(1000);
  expect((await typed(page)).some((t: string) => t.includes("Greedy total"))).toBe(false);
});

test("auto-post off: Post and Copy buttons for this battle and for the total", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: start },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_greedy_post: "off" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, twoBattles);
  await page.waitForTimeout(4500);
  expect(await typed(page)).toEqual([]); // nothing goes out on its own
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#greedy-battle-btn");
  await expect.poll(() => typed(page)).toEqual(["Greedies this battle: Mollybilge 3, Starrybilge 2"]);
  await page.click("#greedy-post-btn");
  await expect.poll(() => typed(page)).toContain("Greedy total: Starrybilge 7, Mollybilge 3");
  await page.click("#greedy-battle-copy");
  expect(await page.evaluate(() => (window as any).__clipboard)).toBe("Greedies this battle: Mollybilge 3, Starrybilge 2");
  await page.click("#greedy-total-copy");
  expect(await page.evaluate(() => (window as any).__clipboard)).toBe("Greedy total: Starrybilge 7, Mollybilge 3");
  await expect(page.locator("#greedy-post-status")).toHaveText("Greedy total copied.");
});

test("a long list is copied one chat line at a time", async ({ page }) => {
  const names = Array.from({ length: 20 }, (_, i) => `Pirate${"abcdefghijklmnopqrst"[i]}name`);
  const big = "[00:05:00] You intercepted the War Frigate 'One'!\n" + names.map((n) => g("00:06:00", n, 2)).join("") + won("00:08:00");
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: start },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_greedy_post: "off", ivt_auto_tabs: "off" } });
  await page.setViewportSize({ width: 280, height: 900 });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, big);
  await page.click('.tabs [data-tab="pillage"]');
  await expect(page.locator("#greedy-rows tr")).toHaveCount(20, { timeout: 15000 });
  const clip = () => page.evaluate(() => (window as any).__clipboard as string);
  for (const [id, label] of [["greedy-battle-copy", "Greedies this battle: "], ["greedy-total-copy", "Greedy total: "]]) {
    await page.click(`#${id}`);
    const rows = page.locator("#greedy-lines-list li");
    const count = await rows.count();
    expect(count).toBeGreaterThan(1);
    await expect(page.locator("#greedy-post-status")).toHaveText(`Line 1 of ${count} copied. Paste it in the game's chat, then copy line 2.`);
    const got = [await clip()]; // Copy already took line 1
    for (let i = 1; i < count; i++) {
      await rows.nth(i).locator("button").click();
      await expect(rows.nth(i).locator("button")).toHaveText("Copied");
      got.push(await clip());
    }
    await expect(page.locator("#greedy-post-status")).toHaveText(`Line ${count} of ${count} copied. That's all of them.`);
    for (const line of got) { expect(line.length).toBeLessThanOrEqual(120); expect(line).not.toContain("\n"); }
    expect(got.join(", ")).toBe(label + names.map((n) => `${n} 2`).join(", ")); // nobody lost or repeated
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(280);
  await page.click("#greedy-lines-hide");
  await expect(page.locator("#greedy-lines")).toBeHidden();
});

test("the four greedy buttons fit a 280 px docked window", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1" } });
  await page.setViewportSize({ width: 280, height: 900 });
  await page.goto("/");
  await page.click('.tabs [data-tab="pillage"]');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(280);
  for (const id of ["greedy-battle-btn", "greedy-post-btn"]) {
    const cut = await page.locator(`#${id}`).evaluate((b) => b.scrollWidth > b.clientWidth + 1);
    expect(cut, `${id} label cut`).toBe(false);
  }
});
