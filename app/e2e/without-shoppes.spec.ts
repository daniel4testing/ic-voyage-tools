// A 1.x version is built without Barnacle for Business (src/edition.ts): nothing about shoppes shows or is asked for.
import { expect, test, type Page } from "@playwright/test";
import { SHOPPES } from "../edition.mjs";
import { PENGYBR, calls, fakeNative, toMode } from "./fake-native";
import { seedRuns } from "./history-seed";
test.skip(SHOPPES, "only for a version without Barnacle for Business");

const WHO = "pengybr@emerald";
/** Everything written on the page, hidden parts and labels too, but for "Shoppes, coming soon" (soon.spec.ts). */
const words = (page: Page) => page.evaluate(() => { for (const e of document.querySelectorAll("#mode-soon, #soon")) e.remove(); return [document.body.innerText, ...[...document.querySelectorAll("body *")].flatMap((e) => [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && !e.matches("script, style")).map((n) => n.textContent!).concat(e.getAttribute("title") ?? "", e.getAttribute("aria-label") ?? "", e.getAttribute("placeholder") ?? ""))].join("\n"); });

test("no word about shoppes in the main window, also for somebody who tried the 2.0 beta", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { windows: [PENGYBR], showNew: true, settings: { ivt_checklist_hidden: "1", ivt_shoppes_view: "1", ivt_tab_order: JSON.stringify(["shoppes", "warnings", "highlights", "crew"]), ivt_history_window: WHO } });
  await page.goto("/");
  await expect(page.locator("#mode-btn")).toContainText("Pillage");
  await expect(page.locator("#new20")).toContainText("New in 1.8");
  for (const mode of ["smh", "pillage"] as const) { await toMode(page, mode); expect((await words(page)).match(/.*(shoppe|for Business).*/gi), mode).toBeNull(); }
  await page.click('[data-tab="warnings"]');
  await page.click("#new20-kraken");
  await expect(page.locator("#tab-kraken")).toBeVisible();
  await expect(page.locator("#mode-btn")).toContainText("SMH");
  await page.waitForTimeout(1500);
  expect((await calls(page, "lists_api")).filter((c) => /shoppes|phone/.test(JSON.stringify(c)))).toEqual([]);
  expect(errors).toEqual([]);
});

test("the setup guide only talks about pillages and hunts", async ({ page }) => {
  await fakeNative(page, { showGuide: true });
  await page.goto("/");
  await expect(page.locator("#guide")).toBeVisible();
  for (let i = 0; i < 6; i++) { expect(await page.locator("#guide").innerText()).not.toMatch(/shoppe|stall/i); await page.click("#guide-next"); }
  await expect(page.locator("#guide")).toBeHidden();
});

test("My page and the full history have no shoppes, and a page made with 2.0 keeps the ones on it", async ({ page }) => {
  await fakeNative(page, { signedIn: true, showNew: true, settings: { ivt_page_window: WHO, ivt_history_window: WHO } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/history.html");
  await page.evaluate(seedRuns, { count: 10, who: WHO });
  await page.reload();
  await expect(page.locator("#new-here, .new-here").first()).toBeVisible();
  expect(await words(page)).not.toMatch(/shoppe|for Business/i);
  await page.goto("/mypage.html");
  await page.evaluate((w) => {
    const [pirate, ocean] = w.split("@"), SECTIONS = ["month", "proud", "fav", "latest", "groups", "mates", "monsters", "duty", "shoppes"];
    sessionStorage.setItem("__pages", JSON.stringify([{ key: `${ocean}/${pirate}`, address: `${ocean}/${pirate}`, ocean: "Emerald", pirate: "Pengybr", on: true, paused: false, takenDown: false, updatedAt: 1,
      look: { order: SECTIONS, on: ["month", "shoppes"], picture: "cheer", colour: "sea", motto: "" },
      content: { pc: "other", runs: 0, shoppes: [{ name: "Test Still", trade: "Distillery", island: "Admiral Island", role: "owner", about: "" }] } }]));
  }, WHO);
  await page.reload();
  await expect(page.locator(".order li")).toHaveCount(8);
  expect(await page.locator(".order, .stack").first().innerText()).not.toMatch(/shoppe/i);
  await page.getByLabel("Motto").fill("Ahoy");
  await expect(page.locator("#saved")).toContainText("Saved.");
  const kept = await page.evaluate(() => JSON.parse(sessionStorage.getItem("__pages")!)[0]);
  expect(kept.look.order).toContain("shoppes");
  expect(kept.content.shoppes).toHaveLength(1);
});

test("Badges come with 1.9: My page doesn't list them, and a page that has them keeps them where they are", async ({ page }) => {
  await fakeNative(page, { signedIn: true, settings: { ivt_page_window: WHO } });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/mypage.html");
  await page.evaluate((w) => {
    const [pirate, ocean] = w.split("@");
    sessionStorage.setItem("__pages", JSON.stringify([{ key: `${ocean}/${pirate}`, address: `${ocean}/${pirate}`, ocean: "Emerald", pirate: "Pengybr", on: true, paused: false, takenDown: false, updatedAt: 1,
      look: { order: ["badges", "month", "proud", "fav", "latest", "groups", "mates", "monsters", "duty", "shoppes"], on: ["badges", "month"], picture: "cheer", colour: "sea", motto: "" }, content: { pc: "other", runs: 0 } }]));
  }, WHO);
  await page.reload();
  await expect(page.locator(".order li")).toHaveCount(8);
  await expect(page.locator(".order")).not.toContainText("Badges");
  await page.getByLabel("Move Proudest moments").press("ArrowUp");
  await expect(page.locator("#saved")).toContainText("Saved.");
  const look = await page.evaluate(() => JSON.parse(sessionStorage.getItem("__pages")!)[0].look);
  expect(look.order.slice(0, 2)).toEqual(["badges", "proud"]);
  expect(look.on).toContain("badges");
});
