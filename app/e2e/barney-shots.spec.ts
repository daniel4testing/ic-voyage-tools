// 1.6.0: Barney on the shot buttons, and the click when the window docks.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const world = (extra: Record<string, string> = {}) => ({
  windows: [PENGYBR], signedIn: true, files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_layout: "compact",
    "ivt_damage:pengybr@emerald": JSON.stringify({ ourShip: "war-frigate", enemyShip: "war-frigate", enemyName: null, events: [] }), ...extra },
});
const shot = (page: Page, side: "us" | "them", n: 1 | 2) => page.locator(`.cmp-btn.${side}[data-icon="shot${n}"]`);

test("a hit on the enemy: Barney cheers and the button says Yay!, then it's back to normal", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  await page.click("[data-tab=damage]");
  const btn = shot(page, "them", 1);
  await btn.click();
  await expect(btn).toHaveClass(/bn-cheer/);
  await expect(btn.locator(".bn-alt")).toHaveText("Yay!");
  await expect(btn.locator(".bn-face svg")).toHaveCount(1);
  await expect(page.locator(".cmp-col.them .cmp-line")).toContainText("1"); // the count doesn't wait for him
  await expect(btn).toHaveText("One shot", { timeout: 4000 });
  await expect(btn).not.toHaveClass(/bn-react/);
});

test("a hit on us: Barney's sad and it says Barnacles!; two quick presses don't stack", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  await page.click("[data-tab=damage]");
  const btn = shot(page, "us", 2);
  await btn.click();
  await btn.click();
  await expect(btn).toHaveClass(/bn-sad/);
  await expect(btn.locator(".bn-alt")).toHaveText("Barnacles!");
  await expect(btn.locator(".bn-face")).toHaveCount(1);
  await expect(btn).toHaveText("Two shots", { timeout: 4000 });
});

test("only One shot and Two shots: Rock / edge stays as it is", async ({ page }) => {
  await fakeNative(page, world());
  await page.goto("/");
  await page.click("[data-tab=damage]");
  const rock = page.locator('.cmp-btn.them[data-icon="rock"]');
  await rock.click();
  await page.waitForTimeout(200);
  await expect(rock).not.toHaveClass(/bn-react/);
});

test("Animate Barney off: no Barney on the buttons", async ({ page }) => {
  await fakeNative(page, world({ ivt_animate_barney: "off" }));
  await page.goto("/");
  await page.click("[data-tab=damage]");
  await shot(page, "them", 1).click();
  await page.waitForTimeout(200);
  await expect(shot(page, "them", 1)).not.toHaveClass(/bn-react/);
});

test("wide layout buttons react too, and nothing spills past the edge in a 280 px window", async ({ page }) => {
  await fakeNative(page, world({ ivt_layout: "auto" }));
  await page.setViewportSize({ width: 760, height: 900 });
  await page.goto("/");
  await page.click("[data-tab=damage]");
  const act = page.locator('#card-them .act[data-icon="shot2"]');
  await act.click();
  await expect(act).toHaveClass(/bn-cheer/);
  await page.setViewportSize({ width: 280, height: 900 });
  await page.reload();
  await page.click("[data-tab=damage]");
  for (const [side, n] of [["us", 2], ["them", 2]] as const) {
    await shot(page, side, n).click();
    await page.waitForTimeout(400); // mid-animation
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(280);
    // The words sit inside the button and aren't cut (Barney's sparkles may poke past its rounded
    // edge, where the button clips them: that's invisible, so it isn't measured).
    const fits = await shot(page, side, n).evaluate((b) => {
      const box = b.getBoundingClientRect();
      const words = b.querySelector(".bn-words")!.getBoundingClientRect();
      const alt = b.querySelector<HTMLElement>(".bn-alt")!;
      return { inside: words.left >= box.left - 0.5 && words.right <= box.right + 0.5, uncut: alt.scrollWidth <= alt.clientWidth + 1 };
    });
    expect(fits).toEqual({ inside: true, uncut: true });
  }
});

test("a click plays when the window snaps beside the game, not each time it follows it", async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__clicks = 0;
    const orig = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () { (window as any).__clicks++; return orig.call(this); };
  });
  await fakeNative(page, world({ ivt_dock: "left" }));
  await page.goto("/");
  // Two ticks per click: one buffer source each
  await expect.poll(() => page.evaluate(() => (window as any).__clicks)).toBe(2);
  await page.waitForTimeout(1500); // still docked, following the game: no more clicks
  expect(await page.evaluate(() => (window as any).__clicks)).toBe(2);
  // The game closes for a while, then opens again: one more click
  await page.evaluate(() => { (window as any).__dockStatus = "none"; });
  await page.waitForTimeout(2500);
  await page.evaluate(() => { (window as any).__dockStatus = "docked"; });
  await expect.poll(() => page.evaluate(() => (window as any).__clicks)).toBe(4);
});

test("the docking click can be turned off", async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__clicks = 0;
    const orig = AudioContext.prototype.createBufferSource;
    AudioContext.prototype.createBufferSource = function () { (window as any).__clicks++; return orig.call(this); };
  });
  await fakeNative(page, world({ ivt_dock: "left", ivt_dock_click: "off" }));
  await page.goto("/");
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as any).__clicks)).toBe(0);
});

test("Windows' animation setting off doesn't stop Barney: only the app's setting does", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await fakeNative(page, world());
  await page.goto("/");
  expect(await page.locator("header.bar .barney .bn-eye").first().evaluate((e) => getComputedStyle(e).animationName)).toBe("bn-blink");
  await page.click("[data-tab=damage]");
  await shot(page, "them", 1).click();
  await expect(shot(page, "them", 1)).toHaveClass(/bn-cheer/);
});

test("full-width buttons in a narrow window (Split) keep their icon and centred words", async ({ page }) => {
  await fakeNative(page, world({ ivt_layout: "split", ivt_dock: "left" }));
  await page.setViewportSize({ width: 300, height: 900 });
  await page.goto("/");
  await page.click("[data-tab=damage]");
  const act = page.locator('#card-us .act[data-icon="shot1"]');
  await act.click();
  await expect(act).toHaveClass(/bn-sad/);
  const look = await act.evaluate((b) => ({ icon: getComputedStyle(b, "::before").display, justify: getComputedStyle(b).justifyContent }));
  expect(look.icon).not.toBe("none");
  expect(look.justify).toBe("center");
});

test("Split: an enemy window closed with its X comes back when you return to the Damage tab", async ({ page }) => {
  await fakeNative(page, world({ ivt_layout: "split", ivt_dock: "left" }));
  await page.setViewportSize({ width: 340, height: 900 });
  await page.goto("/");
  const opens = () => calls(page, "open_enemy_window").then((c) => c.length);
  await page.click("[data-tab=damage]");
  await expect.poll(opens).toBe(1);
  // The window says hello, then the officer closes it with its X
  await page.evaluate(() => (window as any).__deliver("damage-action-json", JSON.stringify({ type: "hello" })));
  await page.evaluate(() => (window as any).__deliver("enemy-closed", null));
  await page.waitForTimeout(600);
  expect(await opens()).toBe(1); // staying on Damage: it stays closed
  await page.click("[data-tab=pillage]");
  await page.click("[data-tab=damage]");
  await expect.poll(opens).toBe(2);
});
