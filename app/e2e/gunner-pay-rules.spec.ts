// Gunner pay rules (beta.9): per segment or a fixed amount for the hunt, typed amounts, soft caps,
// and a minimum number of segments gunned for the fixed amount.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative, tickGunner } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const GAME = "C:\\Users\\me\\AppData\\Local\\Puzzle Pirates\\app\\yohoho_1796852243486.log";
const gline = (text: string) => `2026/12/14 15:00:00:000 INFO hn.doLog: ${text}\n`;
const now = (page: Page) => page.evaluate(() => new Date().toTimeString().slice(0, 8));
const chat = async (page: Page, text: string) => append(page, CHAT, `[${await now(page)}] ${text}\n`);
const pays = async (page: Page) => (await calls(page, "game_command")).filter((c: any) => c.command.kind === "pay").map((c: any) => c.command);

async function hunt(page: Page, left = "0:20") {
  await page.clock.install();
  await fakeNative(page, { windows: [PENGYBR], clientLogs: [GAME],
    files: { [CHAT]: "[15:00:00] Going aboard the Misty Roach...\n", [GAME]: gline("Entering game gunnery.GunneryObject:1(Pengybr):0.") +
      gline("Popped top of stack into view [fromStack=class com.threerings.yohoho.sea.vessel.client.lq, replaced=class com.threerings.piracy.puzzle.duty.gunnery.GunneryPanel]") },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_mode: "smh" } });
  await page.goto("/");
  await page.clock.runFor(1500);
  await chat(page, "Frothkeel has come aboard.");
  await chat(page, "Ohfrogkeel has come aboard.");
  await page.clock.runFor(1500);
  await page.click('.tabs [data-tab="hunt"]');
  await page.fill("#sync-time", left);
  await page.click("#sync-go");
  await tickGunner(page, "Frothkeel");
  await tickGunner(page, "Ohfrogkeel");
}
/** A segment ends: the clock reaches it and the game confirms it. */
async function segmentEnds(page: Page) {
  await page.clock.runFor(21_000);
  await chat(page, "Ye received 4,000 pieces of eight from treasure recently hauled aboard!");
  await page.clock.runFor(2000);
}

test("typed amounts, the defaults, and the limits", async ({ page }) => {
  await hunt(page, "9:00");
  await expect(page.locator("#gunner-amount")).toHaveValue("5,000");
  await page.fill("#gunner-amount", "7500");
  await page.locator("#gunner-amount").press("Enter");
  await expect(page.locator("#gunner-amount")).toHaveValue("7,500");
  await page.fill("#gunner-amount", "500000");
  await page.locator("#gunner-amount").press("Enter");
  await expect(page.locator("#gunner-amount")).toHaveValue("20,000");
  await expect(page.locator("#gunner-limit-note")).toContainText("Lowered to the limit");
  await page.fill("#gunner-amount", "lots");
  await page.locator("#gunner-amount").press("Enter");
  await expect(page.locator("#gunner-amount")).toHaveValue("20,000");
  await expect(page.locator("#gunner-limit-note")).toContainText("Type an amount");

  await page.click("#gmode-fixed");
  await expect(page.locator("#gunner-amount-row")).toBeHidden();
  await expect(page.locator("#gunner-fixed")).toHaveValue("50,000");
  await expect(page.locator("#gunner-min")).toHaveValue("1");
  await expect(page.locator("#gunner-auto-text")).toHaveText("Pay automatically when the hunt ends");
  // Allow higher pay (shared with the greedy pay rules) lets the fixed amount go to 1,000,000
  await page.check("#g-allow-higher");
  await page.fill("#gunner-fixed", "300,000");
  await page.locator("#gunner-fixed").press("Enter");
  await expect(page.locator("#gunner-fixed")).toHaveValue("300,000");
  expect(await page.evaluate(() => localStorage.getItem("ivt_allow_higher_pay"))).toBe("true");
  // Off again: back under the normal limit
  await page.uncheck("#g-allow-higher");
  await expect(page.locator("#gunner-fixed")).toHaveValue("200,000");
});

test("per segment: the typed amount is what's paid", async ({ page }) => {
  await hunt(page);
  await page.fill("#gunner-amount", "7,500");
  await page.locator("#gunner-amount").press("Enter");
  await page.check("#gunner-auto");
  await segmentEnds(page);
  await expect.poll(async () => (await pays(page)).length).toBe(1);
  expect((await pays(page))[0]).toEqual({ kind: "pay", pirate: "Frothkeel", amount: 7500 });
});

test("fixed for the hunt: nothing at the breaks; at the division, gunners with the minimum segments are paid", async ({ page }) => {
  await hunt(page);
  await page.click("#gmode-fixed");
  await page.fill("#gunner-fixed", "50000");
  await page.locator("#gunner-fixed").press("Enter");
  await page.fill("#gunner-min", "2");
  await page.locator("#gunner-min").dispatchEvent("change");
  await page.check("#gunner-auto");

  await segmentEnds(page); // segment 1: both gunning
  await expect(page.locator("#hunt-paycard")).toBeHidden();
  await expect(page.locator("#hunt-log")).toContainText("Segment 1: gunned by Frothkeel, Ohfrogkeel");
  // Ohfrogkeel stops gunning
  await tickGunner(page, "Ohfrogkeel");
  await page.clock.runFor(74_000 + 630_000 - 21_000);
  await segmentEnds(page); // segment 2: Frothkeel only
  await expect(page.locator("#hunt-log")).toContainText("Segment 2: gunned by Frothkeel");
  expect(await pays(page)).toHaveLength(0);

  await chat(page, "The booty has been divided!");
  await page.clock.runFor(1500);
  await expect(page.locator("#hunt-over")).toBeVisible();
  await expect(page.locator("#paycard-note")).toContainText("Not paid, fewer than 2 segments: Ohfrogkeel (1)");
  await expect.poll(async () => (await pays(page)).length).toBe(1);
  expect((await pays(page))[0]).toEqual({ kind: "pay", pirate: "Frothkeel", amount: 50000 });
  await chat(page, "Success: 50,000 pieces of eight sent to Frothkeel.");
  await page.clock.runFor(2000);
  await expect(page.locator("#hunt-paycard")).toBeHidden();
  await expect(page.locator("#hunt-over-text")).toContainText("Gunners paid: Frothkeel, 50,000 each.");
  const history = JSON.parse((await page.evaluate(() => localStorage.getItem("ivt_history:pengybr@emerald")))!);
  expect(history[0].gunnerPay).toBe(50000);
});

test("fixed for the hunt, ended by hand: the pay card shows but nothing is paid by itself", async ({ page }) => {
  await hunt(page);
  await page.click("#gmode-fixed");
  await page.check("#gunner-auto");
  await segmentEnds(page);
  await page.click("#hunt-end");
  await page.clock.runFor(1500);
  await expect(page.locator("#paycard-title")).toHaveText("Hunt over: gunner pay");
  await expect(page.locator("#paycard-who")).toContainText("Frothkeel (1), Ohfrogkeel (1) 50,000 each (100,000 PoE)");
  await page.clock.runFor(5000);
  expect(await pays(page)).toHaveLength(0);
  // Don't pay: the card goes away
  await page.click("#paycard-skip");
  await expect(page.locator("#hunt-paycard")).toBeHidden();
});

test("you can tick yourself: it shows in the hunt, and you're never paid", async ({ page }) => {
  await hunt(page);
  const me = page.locator("#gunner-list > li").first();
  await expect(me).toHaveText("Pengybr (you, not paid)");
  await me.locator("label").click();
  await expect(me.locator("input")).toBeChecked();
  await page.check("#gunner-auto");
  await segmentEnds(page);
  await expect(page.locator("#paycard-who")).toHaveText("Pay Frothkeel, Ohfrogkeel 5,000 each (10,000 PoE).");
  for (const [i, pirate] of ["Frothkeel", "Ohfrogkeel"].entries()) {
    await expect.poll(async () => (await pays(page)).length).toBe(i + 1);
    await chat(page, `Success: 5,000 pieces of eight sent to ${pirate}.`);
    await page.clock.runFor(3000);
  }
  await expect(page.locator("#hunt-paycard")).toBeHidden(); // everyone owed is paid: you don't keep the card open
  await expect(page.locator("#hunt-log")).toContainText("Segment 1: paid Frothkeel, Ohfrogkeel 5,000 each; you gunned too");
  expect((await pays(page)).map((c: any) => c.pirate)).toEqual(["Frothkeel", "Ohfrogkeel"]);
});

test("only yourself ticked, by typing your own name: nobody to pay, per segment or fixed", async ({ page }) => {
  await hunt(page);
  await tickGunner(page, "Frothkeel");
  await tickGunner(page, "Ohfrogkeel");
  await page.fill("#gunner-add", "pengybr");
  await page.locator("#gunner-add").press("Enter");
  await expect(page.locator("#gunner-list > li").first().locator("input")).toBeChecked();
  await page.check("#gunner-auto");
  await segmentEnds(page);
  await expect(page.locator("#paycard-who")).toHaveText("Only you are ticked, so there's nobody to pay.");
  await expect(page.locator("#paycard-pay")).toBeDisabled();
  await page.click("#gmode-fixed");
  await chat(page, "The booty has been divided!");
  await page.clock.runFor(5000);
  await expect(page.locator("#hunt-over")).toBeVisible();
  await expect(page.locator("#hunt-paycard")).toBeHidden();
  expect(await pays(page)).toHaveLength(0);
});
