// beta.8: "Start a new pillage" wipes the current pillage, so it sits apart in red and always asks first.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = {
  windows: [PENGYBR],
  files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" },
};
const dialogs = async (page: any) => (await calls(page, "plugin:dialog|message")) as any[];

test("the bottom of the Pillage tab: hand-off buttons on one row, Start a new pillage apart and red", async ({ page }) => {
  await page.setViewportSize({ width: 370, height: 1000 });
  await fakeNative(page, world);
  await page.goto("/");
  await page.click('.tabs [data-tab="pillage"]');
  const give = await page.locator("#handoff-give").boundingBox(), take = await page.locator("#handoff-take").boundingBox();
  expect(Math.abs(give!.y - take!.y)).toBeLessThan(2);                      // one row
  expect(Math.abs(give!.width - take!.width)).toBeLessThan(2);              // same size
  const fresh = await page.locator("#new-pillage-btn").boundingBox();
  expect(fresh!.y).toBeGreaterThan(give!.y + give!.height + 10);            // apart, below
  const color = await page.locator("#new-pillage-btn").evaluate((e) => getComputedStyle(e).color);
  expect(color).toBe("rgb(244, 164, 146)");                                 // red
  for (const id of ["#handoff-give", "#handoff-take", "#new-pillage-btn"]) {
    expect(await page.locator(id).evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true); // text not cut
  }
});

test("with nothing to lose it just starts; with battles it always asks, and Keep this pillage keeps it", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#new-pillage-btn");
  await page.waitForTimeout(300);
  expect(await dialogs(page)).toHaveLength(0);

  await page.waitForTimeout(1000);
  await append(page, CHAT, "[21:04:00] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n[21:05:00] You intercepted the Xebec 'Thick Bass'!\n"
    + "[21:09:00] The victors plundered 50,000 pieces of eight and 3 units of goods from the defeated vessel.\n[21:09:00] Ye received 100 pieces of eight as your initial cut of the booty!\n");
  await page.waitForTimeout(1500);
  await page.click('.tabs [data-tab="pillage"]'); // a battle switches to the Damage tab
  await expect(page.locator("#pillage-now")).not.toContainText("No pillage yet");

  await page.evaluate(() => { (window as any).__dialog = "cancel"; });
  await page.click("#new-pillage-btn");
  await expect.poll(async () => (await dialogs(page)).length).toBe(1);
  const d = (await dialogs(page))[0];
  expect(d.title).toBe("Start a new pillage?");
  expect(d.message).toContain("This clears the current pillage: 1 battle");
  expect(d.message).toContain("It hasn't ended yet, so it's saved to History first"); // 1.6.5
  expect(JSON.stringify(d.buttons)).toContain('"Clear and start new","Keep this pillage"');
  await expect(page.locator("#pillage-now")).not.toContainText("No pillage yet");  // kept

  await page.evaluate(() => { (window as any).__dialog = undefined; });
  await page.click("#new-pillage-btn");
  await expect.poll(async () => (await dialogs(page)).length).toBe(2);
  await expect(page.locator("#pillage-now")).toContainText("No pillage yet"); // cleared
});

test("Start a new pillage also starts the Damage tab over: score 0-0, no hits, no enemy (our ship stays)", async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 900 });
  const key = "ivt_damage:pengybr@emerald";
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_layout: "auto",
    [key]: JSON.stringify({ ourShip: "war-frigate", enemyShip: "war-frigate", enemyName: "Slow Lamprey", events: [] }) } });
  await page.goto("/");
  await page.click("[data-tab=damage]");
  const click = async (sel: string) => {
    const el = page.locator(sel).first();
    if (!(await el.isVisible())) await page.click("#more-tools > summary");
    await el.click();
  };
  await click('[data-score="wins"][data-delta="1"]');
  await click('[data-score="wins"][data-delta="1"]');
  await click("#card-them .act"); await click("#card-them .act");
  await expect(page.locator("#wins")).toHaveText("2");
  const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), key);
  expect((await saved()).events.length).toBe(2);

  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#new-pillage-btn");
  await page.click("[data-tab=damage]");
  await expect(page.locator("#wins")).toHaveText("0");
  await expect(page.locator("#losses")).toHaveText("0");
  const d = await saved();
  expect(d.events).toEqual([]);
  expect(d.enemyName).toBeNull();
  expect(d.enemyShip).toBeNull();
  expect(d.ourShip).toBe("war-frigate");
});

test("handing off an empty pillage shows only that there's nothing to hand over: no code, no Copy (9.18)", async ({ page }) => {
  await fakeNative(page, { ...world, signedIn: true });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#handoff-give");
  await expect(page.locator("#handoff-give-status")).toContainText("There are no battles yet");
  for (const id of ["#handoff-copy", "#handoff-give-intro", "#handoff-give-note", "#handoff-short", "#handoff-signin", "#handoff-retry"]) await expect(page.locator(id)).toBeHidden();
  await expect(page.locator("#handoff-give-close")).toBeVisible();
  // with a battle, the code comes back
  await append(page, CHAT, "[21:04:00] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n[21:05:00] You intercepted the Xebec 'Thick Bass'!\n");
  await page.waitForTimeout(1500);
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#handoff-give");
  for (const id of ["#handoff-short", "#handoff-copy", "#handoff-give-intro", "#handoff-give-note"]) await expect(page.locator(id)).toBeVisible();
});

// 1.6.5 (#35): End pillage, and Start a new pillage saving an un-ended pillage to History first
const history = (page: any) => page.evaluate(() => {
  const k = Object.keys(localStorage).find((x) => x.startsWith("ivt_history") && !x.includes("last"));
  return k ? JSON.parse(localStorage.getItem(k)!) : [];
});
const oneBattle = async (page: any) => {
  await append(page, CHAT, "[21:04:00] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n[21:05:00] You intercepted the Xebec 'Thick Bass'!\n"
    + "[21:06:00] Seaspray swings a devious blow against Thick Bass, jarring some treasure loose!\n"
    + "[21:09:00] The victors plundered 50,000 pieces of eight and 3 units of goods from the defeated vessel.\n[21:09:00] Ye received 100 pieces of eight as your initial cut of the booty!\n");
  await page.waitForTimeout(1500);
  await page.click('.tabs [data-tab="pillage"]');
};

test("End pillage: saved to History, the counts stay for paying, and the button goes quiet", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
  await expect(page.locator("#end-pillage-btn")).toBeDisabled(); // nothing to end yet
  await oneBattle(page);
  await expect(page.locator("#end-pillage-btn")).toBeEnabled();
  await page.click("#end-pillage-btn");
  await expect(page.locator("#pay-status")).toContainText("saved to History");
  expect(await history(page)).toHaveLength(1);
  expect((await history(page))[0]).toMatchObject({ kind: "pillage", battles: 1 });
  await expect(page.locator("#pillage-now")).not.toContainText("No pillage yet"); // still there to pay
  await expect(page.locator("#end-pillage-btn")).toBeDisabled();
  await page.click("#new-pillage-btn"); // already in History: not saved twice
  await expect(page.locator("#pillage-now")).toContainText("No pillage yet");
  expect(await history(page)).toHaveLength(1);
});

test("Start a new pillage saves an un-ended pillage to History before clearing it", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await oneBattle(page);
  expect(await history(page)).toHaveLength(0);
  await page.click("#new-pillage-btn");
  await expect(page.locator("#pillage-now")).toContainText("No pillage yet");
  expect(await history(page)).toHaveLength(1);
});

test("an empty 'booty divided' pillage saved by an older version shows as no pillage (1.6.5)", async ({ page }) => {
  await fakeNative(page, { ...world, settings: { ...world.settings,
    "ivt_pillage:pengybr@emerald": JSON.stringify({ startedAt: "00:00:00", ended: true, endedAt: "00:02:00", battles: [], crew: {} }) } });
  await page.goto("/");
  await page.click('.tabs [data-tab="pillage"]');
  await expect(page.locator("#pillage-summary")).toHaveText("No pillage yet. Tracking starts when the vessel is set to Pillaging or meets a brigand.");
});
