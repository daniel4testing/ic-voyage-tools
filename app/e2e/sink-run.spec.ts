// Sink runs (1.9): the "Sink run" half of the Atlantis tab. Names are made up.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const t = (minsAgo = 0) => new Date(Date.now() - minsAgo * 60_000).toTimeString().slice(0, 8);
const day = () => { const d = new Date(Date.now() - 20 * 60_000); return `====== ${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ======\n`; };
const sent = (who: string, n: number, at = t()) => `[${at}] Ye have received ${n.toLocaleString("en-US")} pieces of eight from ${who}.\n`;
const aboard = (...who: string[]) => who.map((p) => `[${t()}] ${p} has come aboard.\n`).join("");
const sinks = (...who: string[]) => { const at = t(); return `[${at}] The ship has been sunk!\n` + who.map((p) => `[${at}] ${p} has left the vessel.\n`).join("") + `[${at}] A swabbie has left the vessel.\n`; };
const pays = async (page: Page) => (await calls(page, "game_command")).map((c: any) => c.command ?? c[1]?.command).filter((c: any) => c.kind === "pay");

async function start(page: Page, log = day() + `[${t(2)}] Going aboard the Soggy Herring...\n`, extra: Record<string, string> = {}) {
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: log }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_mode: "smh", ...extra } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="hunt"]');
  await page.click("#hk-sink");
}
async function begin(page: Page, n: string, price: string) {
  await page.fill("#sr-sinks", n);
  await page.fill("#sr-price", price);
  await page.click("#sr-go");
}
const add = async (page: Page, text: string) => { await append(page, CHAT, text); await page.waitForTimeout(1300); };
const rows = (page: Page) => page.locator("#sr-rows > li").allInnerTexts();

test("a run: who owes, each sink, and the message for the ship", async ({ page }) => {
  await start(page);
  await expect(page.locator("#hunt-view")).toBeHidden();
  await expect(page.locator("#sr-first")).toBeVisible(); // the first time
  await begin(page, "3", "15,000");
  await expect(page.locator("#sr-owe")).toHaveText("Boarding");
  await add(page, aboard("Saltywren", "Tidepool", "Coralline") + sent("Coralline", 45000) + sent("Tidepool", 15000) + sent("Saltywren", 5000));
  await expect(page.locator("#sr-owe")).toHaveText("1 owes");
  await expect(page.locator("#sr-phase")).toContainText("10,000 PoE to collect");
  expect((await rows(page))[0]).toContain("Owes 10,000");
  await expect(page.locator("#sr-rows")).toContainText("1 paid for every sink left");
  await page.click("#sr-post");
  await page.waitForTimeout(800);
  expect(JSON.stringify(await calls(page, "game_command"))).toContain("Sink 1 of 3, 15,000 PoE each. Still to pay: Saltywren 10,000");
  await add(page, sent("Saltywren", 10000));
  await expect(page.locator("#sr-owe")).toHaveText("All paid");
  await add(page, sinks("Saltywren", "Tidepool", "Coralline"));
  await expect(page.locator("#sr-ships")).toContainText("1. Soggy Herring");
  await expect(page.locator("#sr-ships")).toContainText("3 pirates aboard");
  await add(page, `[${t()}] Going aboard the Grumpy Halibut...\n` + aboard("Saltywren", "Coralline"));
  await expect(page.locator("#sr-next")).toHaveText("Next: sink 2 of 3");
  await expect(page.locator("#sr-owe")).toHaveText("1 owes");
  // A restart counts nothing twice
  await page.reload();
  await page.waitForTimeout(1500);
  await page.click('.tabs [data-tab="hunt"]');
  await expect(page.locator("#sr-next")).toHaveText("Next: sink 2 of 3");
  await expect(page.locator("#sr-totals")).toContainText("75,000 PoE");
  // The hunt side is still there, untouched
  await page.click("#hk-hunt");
  await expect(page.locator("#hunt-clock")).toBeVisible();
  await expect(page.locator("#hk-sink")).toHaveText("Sink run (1/3)");
});

test("looking back, paying for a friend, and by hand", async ({ page }) => {
  await start(page, day() + sent("Brinebeard", 10000, t(5)) + `[${t(4)}] Going aboard the Soggy Herring...\n`);
  await begin(page, "1", "10000");
  await expect(page.locator("#sr-totals")).toContainText("10,000 PoE");
  await add(page, aboard("Brinebeard", "Coralline", "Traderjo", "Barnabella") + sent("Brinebeard", 10000));
  await expect(page.locator("#sr-ask-text")).toContainText("Brinebeard sent 10,000 more than they need");
  await page.selectOption("#sr-ask-who", "Coralline");
  await page.click("#sr-ask-yes");
  await expect(page.locator("#sr-ask")).toBeHidden();
  await expect(page.locator("#sr-owe")).toHaveText("2 owe");
  await page.click('button[aria-label="Barnabella sails free"]');
  await page.fill("#sr-name", "traderjo");
  await page.click("#sr-add"); // the price, without typing it
  await expect(page.locator("#sr-owe")).toHaveText("All paid");
  await expect(page.locator("#sr-log-title")).toHaveText("Every payment (3)");
  await add(page, sinks("Brinebeard", "Coralline", "Traderjo", "Barnabella"));
  await expect(page.locator("#sr-over-text")).toContainText("Nobody has money to get back");
  await page.click("#sr-done");
  await expect(page.locator("#sr-start")).toBeVisible();
  await expect(page.locator("#sr-first")).toBeHidden();
  await page.click("#sr-past summary");
  await expect(page.locator("#sr-past-list")).toContainText("Soggy Herring");
  await expect(page.locator("#sr-past-list")).toContainText("30,000 PoE");
});

test("paying back: each pirate once, checked with the game, and not the one paid by hand", async ({ page }) => {
  await start(page);
  await begin(page, "5", "10000");
  await add(page, aboard("Mistymarlin", "Tidepool", "Oldgregor") + sent("Mistymarlin", 50000) + sent("Tidepool", 30000) + sent("Oldgregor", 20000));
  await add(page, sinks("Mistymarlin", "Tidepool", "Oldgregor"));
  await page.evaluate(() => { (window as any).confirm = () => true; });
  await page.click("#sr-end");
  await expect(page.locator("#sr-give > li")).toHaveCount(3);
  await add(page, `[${t()}] Success: 10,000 pieces of eight sent to Oldgregor.\n`); // by hand
  await expect(page.locator("#sr-give > li")).toHaveCount(2);
  await expect(page.locator("#sr-cmds")).toContainText("/pay Mistymarlin 40000");
  await expect(page.locator("#sr-pay")).toHaveText("Pay back 2 pirates (60,000)");
  await page.click("#sr-pay");
  await expect.poll(() => pays(page).then((p) => p.length)).toBe(1);
  await add(page, `[${t()}] Success: 40,000 pieces of eight sent to Mistymarlin.\n`);
  await expect.poll(() => pays(page).then((p) => p.length)).toBe(2);
  await add(page, `[${t()}] Unable to pay: Tidepool is not online.\n`);
  await expect(page.locator("#sr-pay-status")).toContainText("1 pirate paid back. 1 still to pay.");
  await expect(page.locator("#sr-give")).toContainText("Not paid: Tidepool is not online");
  await page.click("#sr-pay");
  await expect.poll(() => pays(page).then((p) => p.length)).toBe(3);
  await add(page, `[${t()}] Success: 20,000 pieces of eight sent to Tidepool.\n`);
  await expect(page.locator("#sr-pay-status")).toHaveText("Everyone has their money back.");
  expect(await pays(page)).toEqual([["Mistymarlin", 40000], ["Tidepool", 20000], ["Tidepool", 20000]].map(([pirate, amount]) => ({ kind: "pay", pirate, amount })));
  // The takings sent on afterwards aren't money back
  await add(page, `[${t()}] Success: 30,000 pieces of eight sent to Oldgregor.\n`);
  await expect(page.locator("#sr-totals")).toContainText("Yours to keep");
  await expect(page.locator("#sr-totals div").last()).toContainText("30,000 PoE");
});

test("fits a narrow window", async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 700 });
  await start(page);
  await begin(page, "10", "15000");
  await add(page, aboard("Mistymarlin", "Tidepool", "Longnamedpiratehere") + sent("Tidepool", 35000));
  const wide = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("#sink-view *")].filter((e) => e.offsetParent && !e.closest("svg") && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.id || e.className || e.tagName));
  expect(await wide()).toEqual([]);
  await page.click("#sr-end");
  expect(await wide()).toEqual([]);
});
