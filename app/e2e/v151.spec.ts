// 1.5.1: temporary blocklist entries (Days), "listed by" with pirate names only, warnings that close
// (by hand, Clear all, after a plank, after a while), and History following the pay rules.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative, type FakeList } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const base = { windows: [PENGYBR], files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } };

test("add a pirate for a few days: the warning says it's temporary, listed by the pirate played", async ({ page }) => {
  await fakeNative(page, base);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click("#add-block-btn");
  await expect(page.locator("#bf-days-row")).toBeVisible();
  await page.fill("#bf-pirate", "saltbilge");
  await page.fill("#bf-reason", "Left mid-pillage");
  await page.fill("#bf-days", "0");
  await page.click("#bf-save");
  await expect(page.locator("#bf-error")).toContainText("from 1 to 365");
  await page.fill("#bf-days", "3");
  await page.click("#bf-save");
  await expect(page.locator("#toast")).toContainText("Saltbilge is on My list for 3 days.");
  await append(page, CHAT, "[19:10:00] Saltbilge has come aboard.\n");
  const card = page.locator("#alerts li").first();
  await expect(card).toContainText("listed by Pengybr");
  await expect(card.locator(".temp")).toContainText(/Temporary, until /);
  // Manage lists shows the end too; editing the reason doesn't ask for days, and keeps the end
  await page.click("#lists-manage-btn");
  await expect(page.locator("#lm-rows tr").first()).toContainText(/Emerald · until /);
  await page.locator("#lm-rows tr").first().getByRole("button", { name: "Edit" }).click();
  await expect(page.locator("#bf-days-row")).toBeHidden();
  await page.fill("#bf-reason", "Left mid-pillage twice");
  await page.click("#bf-save");
  await expect(page.locator("#lm-rows tr").first()).toContainText(/until /);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_mylist")!).entries[0]);
  expect(saved).toMatchObject({ pirate: "Saltbilge", reason: "Left mid-pillage twice", by: "Pengybr" });
  expect(saved.expiresAt).toBeGreaterThan(Date.now() + 2.9 * 86_400_000);
});

test("a temporary entry stops warning once it ends", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { ...base, settings: { ...base.settings, ivt_mylist: JSON.stringify({ name: "My list", sharedId: null,
    entries: [{ pirate: "Shortstay", ocean: "Emerald", reason: "One day only", addedAt: 0, by: "Pengybr", expiresAt: Date.now() + 86_400_000 }] }) } });
  await page.goto("/");
  await page.clock.runFor(1500);
  await expect(page.locator("#lists-rows li").first()).toContainText("1 pirate");
  await page.clock.runFor(86_400_000 + 20_000);
  await expect(page.locator("#lists-rows li").first()).toContainText("0 pirates");
  await append(page, CHAT, "[19:10:00] Shortstay has come aboard.\n");
  await page.clock.runFor(2000);
  await expect(page.locator("#alerts li")).toHaveCount(0);
});

test("never a Discord name: old entries show no 'listed by'", async ({ page }) => {
  await fakeNative(page, { ...base, settings: { ...base.settings, ivt_mylist: JSON.stringify({ name: "My list", sharedId: null,
    entries: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Stole from the hold", addedAt: 0, addedBy: "Primer" }] }) } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, CHAT, "[19:10:00] Grimbilge has come aboard.\n");
  const card = page.locator("#alerts li").first();
  await expect(card).toContainText("Stole from the hold");
  await expect(card).not.toContainText("Primer");
  await expect(card).not.toContainText("listed by");
});

test("shared lists: the pirate name and the days are sent, and shown to everyone", async ({ page }) => {
  const shared: FakeList = { id: "S1", name: "IC blocklist", owner: "Primer", role: "editor", showReasons: true, invite: "https://lists.example/l/ICINVITE123456", joined: true, version: 1,
    entries: [{ pirate: "Oldtimer", ocean: "Emerald", reason: "From the old list" }], members: [] };
  await fakeNative(page, { ...base, signedIn: true, sharedLists: [shared] });
  await page.goto("/");
  await page.waitForTimeout(1500);
  await page.click("#add-block-btn");
  await page.selectOption("#bf-list", "S1");
  await page.fill("#bf-pirate", "tidewalker");
  await page.fill("#bf-reason", "Spams vessel chat");
  await page.fill("#bf-days", "7");
  await page.click("#bf-save");
  await expect(page.locator("#toast")).toContainText("Tidewalker is on IC blocklist for 7 days.");
  const sent = await page.evaluate(() => (window as any).__changes);
  expect(sent.at(-1)).toMatchObject({ action: "add", pirate: "Tidewalker", by: "Pengybr", days: 7 });
  await append(page, CHAT, "[19:10:00] Tidewalker has come aboard.\n[19:10:05] Oldtimer has come aboard.\n");
  await expect(page.locator("#alerts li")).toHaveCount(2);
  await expect(page.locator("#alerts li", { hasText: "Tidewalker" })).toContainText("listed by Pengybr");
  await expect(page.locator("#alerts li", { hasText: "Tidewalker" }).locator(".temp")).toContainText("Temporary");
  await expect(page.locator("#alerts li", { hasText: "Oldtimer" })).not.toContainText("listed by");
  // Editing a reason sends "edit" without days, so the end stays
  await page.locator("#alerts li", { hasText: "Tidewalker" }).getByRole("button", { name: "Edit reason" }).click();
  await page.fill("#bf-reason", "Spams and steals");
  await page.click("#bf-save");
  const edit = (await page.evaluate(() => (window as any).__changes)).at(-1);
  expect(edit).toMatchObject({ action: "edit", reason: "Spams and steals" });
  expect("days" in edit).toBe(false);
});

test("close one warning, or all of them", async ({ page }) => {
  await fakeNative(page, { ...base, blocklist: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Stole" }, { pirate: "Saltbilge", ocean: "Emerald", reason: "Left" }, { pirate: "Tidewalker", ocean: "Emerald", reason: "Spam" }] });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await expect(page.locator("#alerts-head")).toBeHidden();
  await append(page, CHAT, "[19:10:00] Grimbilge has come aboard.\n[19:10:01] Saltbilge has come aboard.\n[19:10:02] Tidewalker has applied for the posted job.\n");
  await expect(page.locator("#alerts li")).toHaveCount(3);
  await expect(page.locator("#alerts-count")).toHaveText("3 warnings");
  await page.getByRole("button", { name: "Close the warning about Saltbilge" }).click();
  await expect(page.locator("#alerts li")).toHaveCount(2);
  await expect(page.locator("#alerts")).not.toContainText("Saltbilge");
  await page.click("#alerts-clear");
  await expect(page.locator("#alerts li")).toHaveCount(0);
  await expect(page.locator("#no-alerts")).toBeVisible();
  await expect(page.locator("#alerts-head")).toBeHidden();
});

test("a warning closes a minute after the plank, when the pirate is removed, and after the chosen time", async ({ page }) => {
  await page.clock.install();
  await fakeNative(page, { ...base, blocklist: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Stole" }, { pirate: "Saltbilge", ocean: "Emerald", reason: "Left" }, { pirate: "Tidewalker", ocean: "Emerald", reason: "Spam" }] });
  await page.goto("/");
  await page.clock.runFor(1500);
  // Planked: the game confirms, the card says so, then closes a minute later
  await append(page, CHAT, "[19:03:00] Grimbilge has come aboard.\n");
  await page.clock.runFor(1500);
  await page.locator("#alerts li", { hasText: "Grimbilge" }).getByRole("button", { name: "Plank now" }).click();
  await page.clock.runFor(500);
  expect((await calls(page, "game_command")).at(-1)).toMatchObject({ command: { kind: "plank", pirate: "Grimbilge" } });
  await append(page, CHAT, "[19:03:10] Pengybr forced Grimbilge to walk the plank.\n");
  await page.clock.runFor(1500);
  await expect(page.locator("#alerts li", { hasText: "Grimbilge" })).toContainText("Walked the plank");
  await page.clock.runFor(45_000);
  await expect(page.locator("#alerts li", { hasText: "Grimbilge" })).toHaveCount(1); // still showing "walked the plank"
  await page.clock.runFor(31_000); // checked every 15 s: gone within 75 s
  await expect(page.locator("#alerts li", { hasText: "Grimbilge" })).toHaveCount(0);
  // Removed from the list: the warning goes too
  await append(page, CHAT, "[19:05:00] Saltbilge has come aboard.\n");
  await page.clock.runFor(1500);
  const removeBtn = page.locator("#alerts li", { hasText: "Saltbilge" }).getByRole("button", { name: /Remove from My list/ });
  await removeBtn.click();
  await page.clock.runFor(1000);
  await expect(page.locator("#alerts li", { hasText: "Saltbilge" })).toHaveCount(0);
  // Settings: close after 15 minutes
  await append(page, CHAT, "[19:06:00] Tidewalker has applied for the posted job.\n");
  await page.clock.runFor(1500);
  await expect(page.locator("#alerts li", { hasText: "Tidewalker" })).toHaveCount(1);
  await page.click('.tabs [data-tab="settings"]');
  await page.selectOption("#alert-clear", "15");
  await page.click('.tabs [data-tab="warnings"]');
  await page.clock.runFor(14 * 60_000);
  await expect(page.locator("#alerts li", { hasText: "Tidewalker" })).toHaveCount(1);
  await page.clock.runFor(76_000);
  await expect(page.locator("#alerts li", { hasText: "Tidewalker" })).toHaveCount(0);
});

test("History's top greedier counts won battles only, like the pillage overview", async ({ page }) => {
  await fakeNative(page, { ...base, files: { [CHAT]: "[00:00:00] Going aboard the Hot Carp...\n[00:00:05] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.\n" } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  const g = (t: string, who: string, n: number) => Array.from({ length: n }, () => `[${t}] ${who} swings a devious blow against Wild Dagger, jarring some treasure loose!\n`).join("");
  const won = (t: string) => `[${t}] The victors plundered 50,000 pieces of eight and 10 units of goods from the defeated vessel.\n[${t}] Ye received 1000 pieces of eight as your initial cut of the booty!\n`;
  const lost = (t: string) => `[${t}] The victors plundered 20,000 pieces of eight and 5 units of goods from the defeated vessel.\n[${t}] The victors reclaim 3 Lavish Lockers that had been stolen during the fight.\n`;
  await append(page, CHAT,
    "[00:05:00] You intercepted the War Frigate 'One'!\n" + g("00:06:00", "Starrybilge", 5) + g("00:06:30", "Mollybilge", 7) + won("00:08:00") +
    "[00:10:00] You have been intercepted by the Grand Frigate 'Two'!\n" + g("00:11:00", "Starrybilge", 4) + lost("00:13:00") +
    "[00:15:00] You intercepted the War Frigate 'Three'!\n" + g("00:16:00", "Starrybilge", 4) + g("00:16:30", "Mollybilge", 5) + won("00:18:00") +
    "[00:20:00] You have been intercepted by the Grand Frigate 'Four'!\n" + g("00:21:00", "Starrybilge", 2) + lost("00:23:00") +
    "[00:30:00] The booty has been divided!\n");
  await page.waitForTimeout(1500);
  await page.click('.tabs [data-tab="pillage"]');
  await expect(page.locator("#summary-list")).toContainText("top: Mollybilge, 12");
  await page.click("#view-history");
  await expect(page.locator("#history-list")).toContainText("top greedy Mollybilge (12)");
  await expect(page.locator("#history-list")).not.toContainText("Starrybilge");
});

test("the name at the top right is the pirate being played, never the Discord name", async ({ page }) => {
  // Signed in with Discord ("Tester"), but no game open: nothing shown
  await fakeNative(page, { ...base, windows: [], signedIn: true });
  await page.goto("/");
  await page.waitForTimeout(1500);
  await expect(page.locator("#who")).toHaveText("");
  // The game opens: the pirate's name
  await page.evaluate(() => { (window as any).__windows.push("Puzzle Pirates - Pengybr on the Emerald ocean"); });
  await expect(page.locator("#who")).toHaveText("Pengybr", { timeout: 15_000 });
});

test("owners and members by pirate name: never a Discord name, even for lists made before 1.5.1", async ({ page }) => {
  const old: FakeList = { id: "S1", name: "IC blocklist", owner: null, role: "member", showReasons: true, invite: "https://lists.example/l/ICINVITE123456", joined: true, version: 1,
    entries: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Stole" }], members: [] };
  const mine: FakeList = { id: "S2", name: "Officers", owner: null, role: "owner", showReasons: true, invite: "https://lists.example/l/OFFINVITE123456", joined: true, version: 1,
    entries: [], members: [{ id: "100000000000000002", name: "Mollybilge", role: "member" }, { id: "100000000000000003", name: null, role: "editor" }] };
  const other: FakeList = { id: "S3", name: "Crash Out list", owner: "Starrybilge", role: "member", showReasons: true, invite: "https://lists.example/l/COINVITE1234567", joined: false, version: 1, entries: [], members: [] };
  await fakeNative(page, { ...base, signedIn: true, sharedLists: [old, mine, other],
    settings: { ...base.settings, ivt_mylist: JSON.stringify({ name: "Officers", sharedId: "S2", entries: [] }) } });
  await page.goto("/");
  // The app tells the server which pirate we play, once
  await expect.poll(() => page.evaluate(() => (window as any).__me)).toEqual(["Pengybr"]);
  // A list whose owner's pirate isn't known yet: no name at all
  await expect(page.locator("#lists-rows li", { hasText: "IC blocklist" })).toContainText("shared with you");
  await page.click("#lists-manage-btn");
  await page.selectOption("#lm-list", "S1");
  await expect(page.locator("#lm-about")).toContainText("Shared with you.");
  // Your own list's members: pirate names, or "not known yet"
  await page.selectOption("#lm-list", "my");
  await expect(page.locator("#lm-share")).toContainText("Mollybilge");
  await expect(page.locator("#lm-share")).toContainText("Pirate not known yet");
  await page.click("#lm-close");
  // Joining sends our pirate; the owner shows by pirate name
  await page.click("#lists-join-btn");
  await page.fill("#join-link", "https://lists.example/l/COINVITE1234567");
  await page.click("#join-go");
  await expect(page.locator("#lists-rows li", { hasText: "Crash Out list" })).toContainText("by Starrybilge");
  expect((await page.evaluate(() => (window as any).__joins)).at(-1)).toMatchObject({ pirate: "Pengybr" });
  // Settings › Account doesn't show the Discord name either
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.locator("#account")).toHaveText("Signed in with Discord");
});

test("sharing your list sends your pirate name as its owner", async ({ page }) => {
  await fakeNative(page, { ...base, signedIn: true, blocklist: [{ pirate: "Saltbilge", ocean: "Emerald", reason: "Left" }] });
  await page.goto("/");
  await page.waitForTimeout(1500);
  await page.click("#lists-manage-btn");
  await page.locator("#lm-share button", { hasText: "Share this list" }).click();
  await expect(page.locator("#lists-msg")).toContainText("Shared.");
  expect((await page.evaluate(() => (window as any).__shares)).at(-1)).toMatchObject({ ownerPirate: "Pengybr" });
});
