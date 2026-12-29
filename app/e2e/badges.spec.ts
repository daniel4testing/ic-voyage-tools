// 1.9: badges: Barney's card for a new one, and choosing which show on the pirate page.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";
import { seedRuns } from "./history-seed";

const WHO = "pengybr@emerald", CHAT = "C:\\logs\\Pengybr_emerald_x", PHRASE = "Barney the barnacle hums on the mast";
const card = (page: Page) => page.locator("#badge-card");
const saved = (page: Page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("__pages") ?? "[]")[0]);
const page1 = (on: string[]) => ({ key: "emerald/pengybr", address: "emerald/pengybr", ocean: "Emerald", pirate: "Pengybr", on: true, paused: false, takenDown: false, first: true, updatedAt: 1, look: { order: ["month", "monsters"], on, picture: "cheer", colour: "sea", motto: "" }, content: { pc: "other", runs: 0 } });
const start = "[20:00:00] Going aboard the Hot Carp...\n[20:00:05] This vessel is now Pillaging, Average Brigands.\n";
const pillage = (n: number) => Array.from({ length: n }, (_, i) => { const m = String(5 + i * 4).padStart(2, "0"), e = String(8 + i * 4).padStart(2, "0"); return `[20:${m}:00] You intercepted the Sloop 'Shy Tarpon'!\n[20:${e}:00] The victors plundered 18,000 pieces of eight and 10 units of goods from the defeated vessel.\n[20:${e}:00] Ye received 1000 pieces of eight as your initial cut of the booty!\n`; }).join("") + "[21:00:00] Pengybr is dividing the booty.\n[21:00:10] The booty has been divided!\n";

async function main(page: Page, settings: Record<string, string> = {}) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { signedIn: true, windows: [PENGYBR], files: { [CHAT]: start }, settings: { ivt_log_paths: JSON.stringify({ [WHO]: CHAT }), ivt_checklist_hidden: "1", ...settings } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
  return errors;
}

test("a pillage earns one: the card stays until it's answered, and doesn't come back", async ({ page }) => {
  const errors = await main(page);
  await append(page, CHAT, pillage(8));
  await expect(page.locator("#tab-damage")).toBeVisible(); // the battles opened it
  await page.waitForTimeout(1000);
  await page.click('.tabs [data-tab="pillage"]');
  await expect(card(page)).toBeVisible({ timeout: 20_000 });
  await expect(card(page)).toContainText("A new badge!");
  await expect(card(page)).toContainText("One More Battle, bronze: 8 battles won in one pillage.");
  await page.click('.tabs [data-tab="crew"]');
  await expect(card(page)).toBeHidden();
  await page.click('.tabs [data-tab="pillage"]');
  await expect(card(page)).toBeVisible();
  await card(page).getByRole("button", { name: "Got it" }).click();
  await expect(card(page)).toBeHidden();
  await page.reload();
  await page.waitForTimeout(6000);
  await page.click('.tabs [data-tab="pillage"]');
  await expect(card(page)).toBeHidden();
  expect(errors).toEqual([]);
});

test("somebody with a history sees what they already have, and the card opens My page with badges on", async ({ page }) => {
  await main(page);
  await page.evaluate(seedRuns, { count: 60, who: WHO });
  await page.reload();
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
  await expect(card(page)).toContainText(/You already have \d+ badges!/, { timeout: 20_000 });
  await page.evaluate((p) => sessionStorage.setItem("__pages", JSON.stringify([p])), page1(["month"]));
  await card(page).getByRole("button", { name: "Show it on my page" }).click();
  await expect(card(page)).toBeHidden();
  expect(await calls(page, "open_page_window")).toHaveLength(1);
  await page.goto("/mypage.html");
  await expect(page.locator('.order li[data-s="badges"] input')).toBeChecked();
  await expect(page.locator(".order li").first()).toContainText("Badges");
  await expect(page.locator(".preview")).toContainText("At the Helm");
  await expect.poll(async () => (await saved(page)).look.on).toContain("badges");
  expect(await page.evaluate(() => localStorage.getItem("ivt_page_badges"))).toBeNull();
});

test("My page: progress for each badge, leaving one out, and a link for one", async ({ page }) => {
  await fakeNative(page, { signedIn: true, settings: { ivt_page_window: WHO } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/mypage.html");
  await page.evaluate(seedRuns, { count: 60, who: WHO });
  await page.evaluate((p) => sessionStorage.setItem("__pages", JSON.stringify([p])), page1(["badges", "month", "monsters"]));
  await page.reload();
  const list = page.locator(".badges li"), preview = page.locator(".preview");
  await expect(list).toHaveCount(12);
  await expect(list.filter({ hasText: "At the Helm" })).toContainText(/\d+ of \d+ for (silver|gold)/);
  await expect(preview).toContainText("First Barnacles");
  await expect(preview).toContainText("At the Helm");
  await page.getByLabel("Copy a link to At the Helm").click();
  expect(await page.evaluate(() => (window as any).__clipboard)).toBe("https://barnacle.here/emerald/pengybr?badge=helm");
  await page.getByLabel("Show At the Helm").uncheck();
  await expect(preview).not.toContainText("At the Helm");
  await expect(page.getByLabel("Copy a link to At the Helm")).toHaveCount(0);
  await expect.poll(async () => (await saved(page)).look.hideBadges).toEqual(["helm"]);
  expect((await saved(page)).content.badges.map((b: { id: string }) => b.id)).not.toContain("helm");
  await page.locator(".order").getByRole("checkbox", { name: "Badges" }).uncheck();
  await expect(preview).not.toContainText("First Barnacles");
  await expect(page.locator(".badges")).toContainText("Tick Badges in the list above");
});

test("Barney's waiting game: not a word before it's found, then its badges, with the endings secret", async ({ page }) => {
  await fakeNative(page, { signedIn: true, settings: { ivt_page_window: WHO } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/mypage.html");
  await page.evaluate((p) => sessionStorage.setItem("__pages", JSON.stringify([p])), page1(["badges", "month"]));
  await page.reload();
  const list = page.locator(".badges li"), box = page.locator(".badges");
  await expect(list).toHaveCount(12);
  await expect(box).toContainText("Barney keeps a few more to himself");
  await expect(box).not.toContainText("Barney's game");
  await page.evaluate(() => { localStorage.setItem("ivt_wait_found", "1"); localStorage.setItem("barney-wait-best", "1600"); localStorage.setItem("barney-wait-found", '["atlantis"]'); });
  await page.reload();
  await expect(list).toHaveCount(17);
  await expect(list.filter({ hasText: "Worth the Wait, silver" })).toContainText("1,600 of 5,000 for gold");
  await expect(list.filter({ hasText: "All That Glitters" })).toContainText("An ending of Barney's game");
  await expect(list.filter({ hasText: "???" })).toHaveCount(3);
  await expect(box).not.toContainText("Can We Keep It?");
  await expect(page.locator(".preview")).toContainText("1,600 points in Barney's game");
});

test("Barney's waiting game: back from it, the card shows a new one, and only once for the whole PC", async ({ page }) => {
  await main(page, { ivt_wait_found: "1", ivt_badges_seen: JSON.stringify({ [WHO]: {} }) });
  await page.waitForTimeout(5000);
  await expect(card(page)).toBeHidden();
  await page.click('.tabs [data-tab="settings"]');
  await page.click("#wait-play");
  await expect(page.locator("#wait .wg-go")).toBeVisible();
  await page.evaluate(() => localStorage.setItem("barney-wait-best", "640"));
  await page.getByRole("button", { name: "Back to Barnacle" }).click();
  await page.click('.tabs [data-tab="pillage"]');
  await expect(card(page)).toContainText("Worth the Wait, bronze: 640 points in Barney's game.");
  await card(page).getByRole("button", { name: "Got it" }).click();
  await expect(card(page)).toBeHidden();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_badges_seen")!)["*"])).toEqual({ wait: 1 });
});
