// The first-run setup guide, as a brand-new officer sees it.
import { expect, test } from "@playwright/test";
import { PENGYBR, TANGBARREL, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\Users\\me\\Documents\\Pengybr_emerald_chat.txt";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1796852243486.log";

const PLAYED = `====== 2026/12/11 ======
[21:00:00] Going aboard the Hot Carp...
[21:01:00] This vessel is now Pillaging.
[21:05:00] You intercepted the Sloop 'Grumpy Herring'!
[21:06:00] Hot Carp has grappled Grumpy Herring. A melee breaks out between the crews!
[21:06:30] Seaspray swings a devious blow against Lazy Jack, jarring some treasure loose!
[21:06:40] Seaspray swings a devious blow against Lazy Jack, jarring some treasure loose!
[21:06:50] Quillfin swings a devious blow against Lazy Jack, jarring some treasure loose!
[21:07:00] The victors plundered 6,480 pieces of eight from the defeated vessel.
[21:07:01] Ye received 1,215 pieces of eight as your initial cut of the booty!
[21:15:00] You have been intercepted by the Sloop 'Mean Mackerel'!
[21:16:00] The ship has been sunk!
`;

test("a new officer is walked through setup, each step working as it goes", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showGuide: true, clientLogs: [GAME],
    files: { [CHAT]: PLAYED, [GAME]: "2026/12/11 21:00:00:000 INFO hn.doLog: Opened debug log.\n" } });
  await page.goto("/");
  await expect(page.locator("#guide")).toBeVisible();
  await expect(page.locator("#guide-title")).toHaveText("Welcome aboard");
  await expect(page.locator("#guide-body")).toContainText("No account needed");
  await page.click("#guide-next");
  // What it reads and never does, before it looks for anything
  await expect(page.locator("#guide-title")).toHaveText("What Barnacle reads");
  await expect(page.locator("#guide-body")).toContainText("Never records what you type.");
  await page.locator("#guide-body button", { hasText: "Privacy page" }).click();
  await expect.poll(async () => JSON.stringify(await calls(page, "plugin:opener|open_url"))).toContain("/privacy");
  await page.click("#guide-next");
  // The chat log is found by itself (the game is open, and the file is in Documents)
  await expect(page.locator("#guide-title")).toHaveText("Your chat log");
  await expect(page.locator("#guide-body")).toContainText("✓ Found: Pengybr_emerald_chat.txt (in Documents)");
  // Choosing another by hand still works: the game's .exe is refused, a real file is accepted
  await page.evaluate(() => { (window as any).__pick = "C:\\Program Files\\Puzzle Pirates\\PuzzlePirates.exe"; });
  await page.locator("#guide-body button", { hasText: "Not this one? Choose another" }).click();
  await expect(page.locator("#guide-body")).toContainText("isn't a chat log");
  await expect(page.locator("#guide-body")).toContainText("Pengybr_emerald_chat.txt"); // unchanged
  await page.evaluate((p) => { (window as any).__pick = p; }, CHAT);
  await page.locator("#guide-body button", { hasText: "Not this one? Choose another" }).click();
  await expect(page.locator("#guide-body")).toContainText("✓ Using: Pengybr_emerald_chat.txt");
  // Their last pillage shows straight away, read from that log
  await expect(page.locator(".first-look")).toContainText("Your last pillage");
  await expect(page.locator(".first-look")).toContainText("Dec 11, on the Hot Carp".replace("Dec 11", new Date("2026-12-11T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })));
  await expect(page.locator(".look-numbers")).toHaveText("2 battles1 won1 lost3 greedies");
  await expect(page.locator(".first-look")).toContainText("Most greedies: Seaspray 2, Quillfin 1");
  await page.click("#guide-next");
  // Then the Discord invitation, which can be skipped
  await expect(page.locator("#guide-title")).toHaveText("Join the crew on Discord");
  await expect(page.locator("#guide-join")).toBeChecked();
  await expect(page.locator("#guide-body button", { hasText: "Join and sign in" })).toBeVisible();
  await expect(page.locator("#guide-step")).toContainText("optional");
  await expect(page.locator("#guide-body")).toContainText("You don't need this.");
  await expect(page.locator("#guide-next")).toHaveText("Skip this step");
  await page.click("#guide-next");
  // Docking
  await page.locator("#guide-body button", { hasText: "Right of the game" }).click();
  await expect.poll(async () => (await calls(page, "dock_to_client")).length).toBeGreaterThan(0);
  await page.click("#guide-next");
  await expect(page.locator("#guide-title")).toHaveText("You're set");
  await expect(page.locator("#guide-body")).toContainText("✓ Chat log chosen");
  await expect(page.locator("#guide-body")).toContainText("✓ Game log found", { timeout: 20_000 }); // found by itself
  await expect(page.locator("#guide-body")).toContainText("✓ Docked beside the game");
  await page.click("#guide-next"); // Finish
  await expect(page.locator("#guide")).toBeHidden();
  // Not shown again on restart; can be reopened from Settings
  await page.reload();
  await page.waitForTimeout(800);
  await expect(page.locator("#guide")).toBeHidden();
  await page.click('.tabs [data-tab="settings"]');
  await page.click("#guide-btn");
  await expect(page.locator("#guide-title")).toHaveText("Welcome aboard");
  await page.click("#guide-skip");
  await expect(page.locator("#guide")).toBeHidden();
});

test("officers who are already set up never see it", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showGuide: true, files: { [CHAT]: "" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }) } });
  await page.goto("/");
  await page.waitForTimeout(800);
  await expect(page.locator("#guide")).toBeHidden();
});

test("before the game is open: asks who you are, and shows that pirate's last pillage", async ({ page }) => {
  await fakeNative(page, { windows: [], showGuide: true, files: {
    [CHAT]: PLAYED, "C:\\Users\\me\\Tangbarrel_emerald_t": "[20:00:00] Hello\n", "C:\\Users\\me\\Seaspray_emerald_notes": "not a log\n" } });
  await page.goto("/");
  await page.click("#guide-next");
  await page.click("#guide-next");
  await expect(page.locator("#guide-title")).toHaveText("Is this you?");
  await expect(page.locator(".who-list li")).toHaveCount(2); // the file that isn't a chat log is left out
  await expect(page.locator(".who-list li").first()).toContainText("PengybrEmerald, last used today");
  await page.locator(".who-list li", { hasText: "Pengybr" }).locator("button").click();
  await expect(page.locator("#guide-title")).toHaveText("Your chat log");
  await expect(page.locator("#guide-body")).toContainText("✓ Found: Pengybr_emerald_chat.txt (in Documents)");
  await expect(page.locator(".look-numbers")).toContainText("2 battles");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_log_paths")!))).toEqual({ "pengybr@emerald": "C:\\Users\\me\\Documents\\Pengybr_emerald_chat.txt" });
  // Opening the game as another pirate still follows that one, with their own log
  await page.evaluate((t) => { (window as any).__windows = [t]; }, TANGBARREL);
  await expect(page.locator("#guide-body")).toContainText("Tangbarrel_emerald_t", { timeout: 20_000 });
});

test("one pirate found, but it's someone else's: carries on by waiting for the game", async ({ page }) => {
  await fakeNative(page, { windows: [], showGuide: true, files: { [CHAT]: PLAYED } });
  await page.goto("/");
  await page.click("#guide-next");
  await page.click("#guide-next");
  await expect(page.locator(".who-list button")).toHaveText("Yes, that's me");
  await page.locator("#guide-body button", { hasText: "That's not me" }).click();
  await expect(page.locator("#guide-body")).toContainText("Waiting for the game");
  expect(await page.evaluate(() => localStorage.getItem("ivt_log_paths"))).toBeNull();
});

test("the Discord step: the tick decides whether signing in joins the server", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], showGuide: true, files: { [CHAT]: PLAYED } });
  await page.goto("/");
  await page.click("#guide-next");
  await page.click("#guide-next");
  await page.click("#guide-next");
  await page.locator("#guide-body button", { hasText: "Just look around" }).click();
  await expect.poll(async () => JSON.stringify(await calls(page, "plugin:opener|open_url"))).toContain("discord.gg/");
  await page.locator("#guide-join").click();
  await page.locator("#guide-body button", { hasText: "Sign in with Discord" }).click();
  await expect(page.locator("#guide-body button", { hasText: "Waiting for Discord" })).toBeDisabled();
  await expect.poll(async () => JSON.stringify(await calls(page, "plugin:opener|open_url"))).toContain("/auth/app?");
  expect(JSON.stringify(await calls(page, "plugin:opener|open_url"))).not.toContain("join=1");
});

test("in a small window, every step's buttons are in sight and a step starts at its top", async ({ page }) => {
  await page.setViewportSize({ width: 300, height: 420 });
  await fakeNative(page, { windows: [PENGYBR], showGuide: true, files: { [CHAT]: PLAYED } });
  await page.goto("/");
  for (let i = 0; i < 6; i++) {
    await expect(page.locator("#guide-step")).toContainText(`step ${i + 1} of 6`);
    for (const id of ["#guide-title", "#guide-next"]) await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
    expect(await page.locator("#guide-body").evaluate((e) => e.scrollTop)).toBe(0);
    await page.locator("#guide-body").evaluate((e) => { e.scrollTop = 9999; });
    await page.click("#guide-next");
  }
  await expect(page.locator("#guide")).toBeHidden();
});
