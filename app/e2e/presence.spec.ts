// 1.7: Barnacle on your Discord profile. What reaches the native side, and that no name ever does.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

const LOG = "C:\\logs\\Pengybr_emerald_x.log";
const sent = (page: Page) => page.evaluate(() => (window as any).__calls.filter((c: any) => c[0] === "set_discord_activity").map((c: any) => c[1].activity));
const last = async (page: Page) => (await sent(page)).at(-1);

const open = async (page: Page, extra: Record<string, unknown> = {}) => {
  await fakeNative(page, { windows: [PENGYBR], files: { [LOG]: "" },
    settings: { ivt_checklist_hidden: "1", ivt_log_paths: JSON.stringify({ "pengybr@emerald": LOG }) }, ...extra });
  await page.goto("/");
};
const pick = async (page: Page, value: string) => { await page.click("[data-tab=settings]"); await page.check(`input[name=presence][value=${value}]`); };

test("starts on only the name, and there's no way to pick nothing", async ({ page }) => {
  await open(page);
  await expect.poll(() => last(page)).toMatchObject({ details: null, state: null, start: null });
  await page.click("[data-tab=settings]");
  await expect(page.locator("input[name=presence]")).toHaveCount(3);
  await expect(page.locator("input[name=presence][value=name]")).toBeChecked();
});

test("a pillage shows what was chosen, never a name, and the choice is remembered", async ({ page }) => {
  await open(page);
  await expect.poll(() => sent(page).then((s) => s.length)).toBeGreaterThan(0);
  const t = new Date().toTimeString().slice(0, 8);
  await page.evaluate(([path, time]) => (window as any).__append(path,
    `[${time}] Going aboard the Sneaky Herring...\n[${time}] This vessel is now Pillaging.\n`), [LOG, t]);
  await pick(page, "doing");
  await expect.poll(() => last(page), { timeout: 15_000 }).toMatchObject({ details: "Pillaging", state: null, start: null });
  await pick(page, "all");
  await expect.poll(() => last(page)).toMatchObject({ details: "Pillaging on Emerald" });
  expect((await last(page)).start).toBeGreaterThan(Date.now() / 1000 - 120);
  expect(JSON.stringify(await sent(page))).not.toMatch(/Pengybr|Herring/);
  await page.reload();
  await page.click("[data-tab=settings]");
  await expect(page.locator("input[name=presence][value=all]")).toBeChecked();
});

test("a blockade being played shows the cannon, without its island or flags", async ({ page }) => {
  const now = Date.now();
  const json = JSON.stringify({ blockades: [{ blockadeId: 7, island: "Kasidim Island", event: false, state: "active", round: 0, roundStarted: true, roundTime: now - 600_000,
    teams: [{ teamId: 1, name: "Just Good Business", role: "attacker", roundsWon: 0, points: 5 }, { teamId: 2, name: "United Armada", role: "defender", roundsWon: 0, points: 3 }] }] });
  await open(page, { blockades: { emerald: json } });
  await pick(page, "all");
  await expect.poll(() => last(page), { timeout: 20_000 }).toMatchObject({ details: "Watching a blockade", state: "Emerald", picture: "cannon", start: Math.floor((now - 600_000) / 1000) });
  expect(JSON.stringify(await sent(page))).not.toMatch(/Kasidim|Business|Armada/);
});
