// Sending chat to Discord DMs: only after agreeing, only what's chosen, only while idle or puzzling.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1.log";
const world = {
  windows: [PENGYBR], signedIn: true, clientLogs: [GAME],
  blocklist: [{ pirate: "Saltbilge", ocean: "Emerald", reason: "Stole from the hold." }],
  files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n", [GAME]: "2026/12/11 19:00:00:000 INFO hn.doLog: Entering game gunnery.GunneryObject:1(Pengybr):0.\n2026/12/11 19:00:30:000 INFO hn.doLog: Popped top of stack into view [fromStack=class a, replaced=class com.threerings.piracy.puzzle.duty.gunnery.GunneryPanel]\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" },
};
const dms = (page: any) => page.evaluate(() => (window as any).__dms ?? []);
const gameLine = (t: string, text: string) => `2026/12/11 ${t}:000 INFO hn.doLog: ${text}\n`;

test("nothing is sent without agreeing; cancelling leaves it off", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await page.selectOption("#fw-what", "tells");
  await expect(page.locator("#consent")).toBeVisible();
  await expect(page.locator("#consent")).toContainText("We don't store any of it");
  await page.click("#consent-no");
  await expect(page.locator("#consent")).toBeHidden();
  await expect(page.locator("#fw-what")).toHaveValue("off");
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("ivt_forward") ?? "{}")).consent ?? null).toBeNull();
});

test("tells and alerts go to Discord while idle, not while you're at the keyboard", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, world);
  await page.goto("/");
  await page.clock.runFor(2000);
  await page.click('.tabs [data-tab="settings"]');
  await page.selectOption("#fw-what", "alerts");
  await page.click("#consent-yes");
  await expect(page.locator("#fw-status")).toContainText("sent while you're idle");
  // At the keyboard: nothing goes
  await append(page, CHAT, '[19:01:00] Tangbarrel tells ye, "you there?"\n');
  await page.clock.runFor(20_000);
  expect(await dms(page)).toHaveLength(0);
  // Idle 3+ minutes: tells, job applications, attacks and blocklist warnings go, batched
  await page.evaluate(() => { (window as any).__idle = 400; });
  await page.clock.runFor(11_000);
  await append(page, CHAT, '[19:05:00] Tangbarrel tells ye, "are you running the 8pm pilly?"\n[19:05:10] Quillfin has applied for the posted job.\n' +
    "[19:06:00] You have been intercepted by the Grand Frigate 'Tall Mullet'!\n[19:06:30] Saltbilge has come aboard.\n" +
    '[19:06:40] Omnibilge trade chats, "selling trinkets"\n');
  await page.clock.runFor(10_000);
  const sent = (await dms(page)).flat();
  expect(sent).toEqual([
    '`19:05` 💬 **Tangbarrel** tells ye: are you running the 8pm pilly?',
    "`19:05` 📝 **Quillfin** applied for the posted job",
    "`19:06` ⚔️ Your ship was attacked by the Grand Frigate *Tall Mullet*",
    "`19:06` 🚫 Blocklisted **Saltbilge** came aboard (listed: Stole from the hold.)",
  ]); // trade chat wasn't ticked
  await expect(page.locator("#fw-status")).toContainText("Last sent at");
});

test("while puzzling; watched words from any channel; your own lines never", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_forward: JSON.stringify({ consent: 1, what: "tells", trade: false, global: false, words: ["smh", "pengybr"], whenIdle: false, whenPuzzle: true }) } });
  await page.goto("/");
  await page.clock.runFor(18_000); // the game log gets linked
  await append(page, GAME, gameLine("19:10:00", "Entering game navi.NaviObject:2(Pengybr):0."));
  await page.clock.runFor(2000);
  await append(page, CHAT, '[19:10:10] Napkeel global chats, "anyone up for SMH tonight?"\n[19:10:12] Elderbilge officer chats, "Pengybr can you nav?"\n' +
    '[19:10:14] Reedkeel global chats, "selling smhs"\n[19:10:16] Pengybr global chats, "smh at 9"\n[19:10:18] Tangbarrel tells ye, "nice nav"\n');
  await page.clock.runFor(10_000);
  expect((await dms(page)).flat()).toEqual([
    "`19:10` 🌐 [global] **Napkeel**: anyone up for SMH tonight?",
    "`19:10` ⚓ [officer] **Elderbilge**: Pengybr can you nav?",
    '`19:10` 💬 **Tangbarrel** tells ye: nice nav',
  ]);
  // Out of the puzzle: nothing more goes
  await append(page, GAME, gameLine("19:12:00", "Popped top of stack into view [fromStack=class a, replaced=class com.threerings.piracy.puzzle.duty.navi.NaviPanel]"));
  await page.clock.runFor(2000);
  await append(page, CHAT, '[19:12:10] Tangbarrel tells ye, "you back?"\n');
  await page.clock.runFor(10_000);
  expect((await dms(page)).flat()).toHaveLength(3);
});

test("closed DMs are explained; the test DM works; Turn it all off", async ({ page }) => {
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_forward: JSON.stringify({ consent: 1, what: "tells", trade: false, global: false, words: [], whenIdle: true, whenPuzzle: false }) } });
  await page.goto("/");
  await page.click('.tabs [data-tab="settings"]');
  await page.click("#fw-test");
  await expect(page.locator("#fw-status")).toContainText("Test sent");
  await page.evaluate(() => { (window as any).__notifyReply = { status: 409, body: JSON.stringify({ ok: false, reason: "dm_closed" }) }; });
  await page.click("#fw-test");
  await expect(page.locator("#fw-status")).toContainText("Join the Barnacle Discord server");
  await page.click("#fw-off");
  await expect(page.locator("#fw-what")).toHaveValue("off");
  await expect(page.locator("#fw-status")).toHaveText("Off.");
});

test("chat channel chips: only the picked channels are sent", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_forward: JSON.stringify({ consent: 1, consentVersion: "1.0.0", what: "off", trade: true, global: false, words: [], whenIdle: true, whenPuzzle: false }) } });
  await page.goto("/");
  await page.clock.runFor(2000);
  await page.click('.tabs [data-tab="settings"]');
  // 1.3's "Trade chat" tick carried over as the Trade chip
  await expect(page.locator("#fw-channels button", { hasText: "Trade" })).toHaveAttribute("aria-pressed", "true");
  await page.locator("#fw-channels button", { hasText: "Flag officer" }).click();
  await page.locator("#fw-channels button", { hasText: "Trade" }).click(); // off again
  await expect(page.locator("#fw-channels button", { hasText: "Flag officer" })).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => { (window as any).__idle = 400; });
  await page.clock.runFor(11_000);
  await append(page, CHAT, '[19:20:00] Elderbilge flag officer chats, "blockade meeting at 9"\n[19:20:05] Omnibilge trade chats, "selling"\n[19:20:07] Tangbarrel officer chats, "x"\n');
  await page.clock.runFor(10_000);
  expect((await dms(page)).flat()).toEqual(["`19:20` 🏴 [flag officer] **Elderbilge**: blockade meeting at 9"]);
});

test("logoff warning: one DM after 12 minutes without using the game, even if busy elsewhere", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { ...world, settings: { ...world.settings, ivt_forward: JSON.stringify({ consent: 1, what: "off", channels: [], words: [], whenIdle: true, whenPuzzle: false, logoffWarning: true }) } });
  await page.goto("/");
  await page.clock.runFor(12_000); // playing: game in front, active
  // Busy in Discord: active on the PC, but not in the game
  await page.evaluate(() => { (window as any).__front = false; (window as any).__idle = 2; });
  await page.clock.runFor(11 * 60_000);
  expect(await dms(page)).toHaveLength(0);
  await page.clock.runFor(70_000);
  expect((await dms(page)).flat()).toEqual([expect.stringMatching(/^⏰ \*\*Pengybr\*\*: Puzzle Pirates will log you off in about 3 minutes/)]);
  await page.clock.runFor(2 * 60_000);
  expect(await dms(page)).toHaveLength(1); // once per idle stretch
  // Back in the game: the next idle stretch warns again
  await page.evaluate(() => { (window as any).__front = true; (window as any).__idle = 1; });
  await page.clock.runFor(20_000);
  await page.evaluate(() => { (window as any).__front = false; });
  await page.clock.runFor(12 * 60_000 + 20_000);
  expect(await dms(page)).toHaveLength(2);
});
