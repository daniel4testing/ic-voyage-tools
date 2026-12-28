// 2.0: the music bar at the bottom of the main window (src/music.ts). The native side is played by __deliver("music", …).
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, fakeNative } from "./fake-native";

const song = { title: "Leave Her, Johnny", artist: "The Bilge Rats", playing: true, pos: 60, len: 240, toggle: true, next: true, previous: true };
const open = async (page: Page, settings: Record<string, string> = {}) => {
  await fakeNative(page, { windows: [PENGYBR], settings: { ivt_checklist_hidden: "1", ...settings } });
  await page.goto("/");
  await page.waitForFunction(() => (window as any).__calls.some(([c]: [string]) => c === "music_watch"));
};
const play = (page: Page, now: unknown) => page.evaluate((p) => (window as any).__deliver("music", p), now);
const calls = (page: Page, cmd: string) => page.evaluate((c) => (window as any).__calls.filter(([n]: [string]) => n === c).map(([, a]: [string, unknown]) => a), cmd);
const bar = (page: Page) => page.locator("#music");

test("no bar until something plays, on every tab while it does, and gone after", async ({ page }) => {
  await open(page);
  await expect(bar(page)).toBeHidden();
  const before = await page.locator("#main-area").evaluate((e) => e.clientHeight);
  await play(page, song);
  await expect(bar(page)).toContainText("Leave Her, Johnny");
  await expect(bar(page)).toContainText("The Bilge Rats");
  for (const t of ["pillage", "damage", "crew", "settings", "warnings"]) {
    await page.click(`.tabs [data-tab="${t}"]`);
    const box = (await bar(page).boundingBox())!;
    expect(box.y + box.height).toBe(800);
  }
  // the tab gets shorter instead of being covered
  expect(await page.locator("#main-area").evaluate((e) => e.clientHeight)).toBe(before - 56);
  await play(page, null);
  await expect(bar(page)).toBeHidden();
  expect(await page.locator("#main-area").evaluate((e) => e.clientHeight)).toBe(before);
});

test("Barney dances while it plays and sleeps when it's paused", async ({ page }) => {
  await open(page);
  await play(page, song);
  await expect(page.locator(".mus .bn-music")).toBeVisible();
  await expect(page.locator(".mus .bn-music-sleepy")).toBeHidden();
  const dance = () => page.locator(".mus-dance").evaluate((e) => getComputedStyle(e).animationName);
  expect(await dance()).toBe("mus-dance");
  await play(page, { ...song, playing: false });
  await expect(page.locator(".mus .bn-music")).toBeHidden();
  await expect(page.locator(".mus .bn-music-sleepy")).toBeVisible();
  await expect(bar(page)).toContainText("Paused · The Bilge Rats");
  expect(await dance()).toBe("none");
});

test("with Animate Barney off he sits still", async ({ page }) => {
  await open(page, { ivt_animate_barney: "off" });
  await play(page, song);
  expect(await page.locator(".mus-dance").evaluate((e) => getComputedStyle(e).animationName)).toBe("none");
  expect(await page.locator(".mus-note").first().evaluate((e) => getComputedStyle(e).opacity)).toBe("0");
});

test("the buttons ask the player, and are off when it doesn't offer them", async ({ page }) => {
  await open(page);
  await play(page, song);
  await page.getByRole("button", { name: "Pause" }).click();
  await page.getByRole("button", { name: "Next song" }).click();
  await page.getByRole("button", { name: "Previous song" }).click();
  expect(await calls(page, "music_press")).toEqual([{ button: "toggle" }, { button: "next" }, { button: "previous" }]);
  await play(page, { ...song, playing: false, next: false, previous: false });
  await expect(page.getByRole("button", { name: "Play", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Next song" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Previous song" })).toBeDisabled();
});

test("the switch in Settings turns it off for good, and on again", async ({ page }) => {
  await open(page);
  await play(page, song);
  await page.click('.tabs [data-tab="settings"]');
  await page.locator("#music-bar").uncheck();
  await expect(bar(page)).toBeHidden();
  await play(page, song); // one that was already on its way
  await expect(bar(page)).toBeHidden();
  await page.reload();
  await expect(page.locator("#music-bar")).not.toBeChecked();
  await expect.poll(() => calls(page, "music_watch")).toEqual([{ on: false }]);
  await page.click('.tabs [data-tab="settings"]');
  await page.locator("#music-bar").check();
  await expect.poll(() => calls(page, "music_watch")).toEqual([{ on: false }, { on: true }]);
  await play(page, song);
  await expect(bar(page)).toBeVisible();
});

test("a song's name is only text, and a long one is cut short even at 280 px", async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 500 });
  await open(page);
  await play(page, { ...song, title: "<img src=x onerror=alert(1)> three hours of sea shanties to pillage to", artist: "A very long name for a band of pirates and their parrots" });
  await expect(page.locator(".mus-song b")).toContainText("<img src=x");
  expect(await page.locator(".mus-song img").count()).toBe(0);
  expect(await bar(page).evaluate((e) => [e.scrollWidth, e.clientWidth])).toEqual([280, 280]);
  await expect(page.getByRole("button", { name: "Previous song" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
});

test("Barney's surprise song: your music pauses, his song is in the bar, and yours comes back", async ({ page }) => {
  await open(page);
  await play(page, song);
  await page.click('.tabs [data-tab="settings"]');
  await page.getByRole("button", { name: "Hear one now" }).click();
  await expect.poll(() => calls(page, "music_press")).toEqual([{ button: "toggle" }]); // his song could be read, and the sound is on
  await play(page, { ...song, playing: false });
  await expect(bar(page)).toContainText("Barney (yours is next)");
  await expect(bar(page)).toHaveClass(/says/, { timeout: 12_000 }); // his words, while he says them
  await expect(page.locator(".mus-song span")).toBeHidden();
  await expect(page.locator(".mus .bn-music")).toBeVisible();
  await page.locator("#music").getByRole("button", { name: "Next song" }).click(); // enough
  expect(await calls(page, "music_press")).toHaveLength(2);
  await play(page, song);
  await expect(bar(page)).toContainText("Leave Her, Johnny");
});

test("a surprise song plays to its end by itself", async ({ page }) => {
  await open(page);
  await page.click('.tabs [data-tab="settings"]');
  await page.getByRole("button", { name: "Hear one now" }).click();
  await expect(bar(page)).toContainText("Barney");
  await expect(bar(page)).toBeHidden({ timeout: 25_000 });
  expect(await calls(page, "music_press")).toEqual([]); // nothing was playing, so nothing starts
});

test("the switch for the surprise songs is remembered, and rests while the bar is off", async ({ page }) => {
  await open(page);
  await page.click('.tabs [data-tab="settings"]');
  await page.getByLabel("Barney's surprise songs").uncheck();
  await page.reload();
  await page.click('.tabs [data-tab="settings"]');
  await expect(page.getByLabel("Barney's surprise songs")).not.toBeChecked();
  await page.locator("#music-bar").uncheck();
  await expect(page.getByLabel("Barney's surprise songs")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Hear one now" })).toBeDisabled();
});
