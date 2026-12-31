// 1.8: The Barnacle Bugle: asking once, the line when division starts, your own message, Copy, and the thank-you when it can't.
import { expect, test, type Page } from "@playwright/test";
import { THANKS_LINE } from "../src/thanks";
import { PENGYBR, append, calls, fakeNative, toMode, type World } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const start = "[20:00:00] Going aboard the Hot Carp...\n[20:00:02] Pretendpolly has come aboard.\n[20:00:05] This vessel is now Pillaging, Average Brigands.\n";
const battle = "[20:05:00] You intercepted the War Brig 'Grim Haddock'!\n[20:06:00] Pretendpolly swings a devious blow against Brigand One, jarring some treasure loose!\n[20:08:00] The victors plundered 50,000 pieces of eight and 10 units of goods from the defeated vessel.\n[20:08:00] Ye received 1000 pieces of eight as your initial cut of the booty!\n";
const LINE = "Extra, extra! Brigands ask for their hats back. Thanks for jobbing, mates! Read all about it: https://barnacle.here/bugle/abc234";
const typed = async (page: Page, kind: string) => (await calls(page, "game_command")).filter((c: any) => c.command.kind === kind);
const sent = (page: Page) => page.evaluate(() => (window as any).__bugles ?? []);

async function open(page: Page, bugle: object | null, world: World = {}) {
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: start }, signedIn: true, ...world,
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ...(bugle ? { ivt_bugle: JSON.stringify(bugle) } : {}), ...world.settings } });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click('.tabs [data-tab="pillage"]');
}

test("nothing goes online before a yes, and the thank-you still goes out", async ({ page }) => {
  await open(page, null);
  await expect(page.locator("#bugle")).toContainText("I've started a newspaper!");
  await append(page, CHAT, battle + "[21:00:00] Pengybr is dividing the booty.\n[21:00:10] The booty has been divided!\n");
  await expect.poll(async () => (await typed(page, "thanks")).length, { timeout: 15000 }).toBe(1);
  expect(await sent(page)).toHaveLength(0);
});

test("said yes: the line goes out when division starts, once, instead of the thank-you", async ({ page }) => {
  await open(page, null);
  await page.click("#bugle >> text=Yes, in crew chat");
  await expect(page.locator("#bugle-send")).toHaveValue("crew");
  await append(page, CHAT, battle + "[21:00:00] Pengybr is dividing the booty.\n");
  await expect.poll(async () => (await typed(page, "bugle")).length, { timeout: 15000 }).toBe(1);
  expect((await typed(page, "bugle"))[0]).toMatchObject({ bringToFront: false, pirate: "Pengybr", command: { channel: "crew", code: "abc234", text: LINE.replace(/ https.*/, "") } });
  await append(page, CHAT, `[21:00:03] Pengybr shouts, "${LINE}"\n[21:00:20] Pengybr is dividing the booty.\n[21:00:25] The booty has been divided!\n`);
  await expect(page.locator("#bugle-status")).toHaveText(/^The Bugle posted at \d\d:\d\d\.$/, { timeout: 15000 });
  await page.waitForTimeout(5000);
  expect(await typed(page, "bugle")).toHaveLength(1);
  expect(await typed(page, "thanks")).toHaveLength(0);
  const [first] = await sent(page);
  expect(first.facts).toMatchObject({ kind: "pillage", ocean: "Emerald", captain: "Pengybr", ship: "Hot Carp", crew: ["Pengybr", "Pretendpolly"], battles: [{ name: "Grim Haddock", win: true, poe: 1000, greedies: { Pretendpolly: 1 } }] });
  await expect(page.locator(".bugle-last b")).toHaveText("Brigands ask for their hats back");
});

test("no connection: the thank-you goes out as usual", async ({ page }) => {
  await open(page, { send: "crew" });
  await page.evaluate(() => { (window as any).__bugleDown = true; });
  await append(page, CHAT, battle + "[21:00:00] Pengybr is dividing the booty.\n[21:00:10] The booty has been divided!\n");
  await expect(page.locator("#bugle-status")).toHaveText("No Bugle this time: no connection.", { timeout: 15000 });
  await expect.poll(async () => (await typed(page, "thanks")).length, { timeout: 15000 }).toBe(1);
  expect(await typed(page, "bugle")).toHaveLength(0);
});

test("someone else divides, or old lines are read: no Bugle", async ({ page }) => {
  await open(page, { send: "crew" }, { files: { [CHAT]: start + battle + "[21:00:00] Pengybr is dividing the booty.\n" }, settings: { ivt_log_offsets: JSON.stringify({ [CHAT]: start.length }) } });
  await append(page, CHAT, "[21:01:00] Tangbarrel is dividing the booty.\n");
  await page.waitForTimeout(4000);
  expect(await sent(page)).toHaveLength(0);
  expect(await typed(page, "bugle")).toHaveLength(0);
});

test("copying it yourself: nothing is typed but the thank-you, and Copy has the whole line", async ({ page }) => {
  await open(page, { send: "copy" });
  await append(page, CHAT, battle + "[21:00:00] Pengybr is dividing the booty.\n[21:00:10] The booty has been divided!\n");
  await expect(page.locator(".bugle-last b")).toHaveText("Brigands ask for their hats back", { timeout: 15000 });
  await page.click('.tabs [data-tab="pillage"]'); // the battle opened the Damage tab
  await page.click("#toast >> text=Copy the message");
  expect(await page.evaluate(() => (window as any).__clipboard)).toBe(`/crew /shout ${LINE}`);
  await expect.poll(async () => (await typed(page, "thanks")).length, { timeout: 15000 }).toBe(1);
  expect(THANKS_LINE).toContain("Thanks"); expect(await typed(page, "bugle")).toHaveLength(0);
  await page.click("#bugle >> text=Delete it");
  await expect(page.locator("#bugle-status")).toHaveText("That issue is gone from the web.");
  await expect(page.locator(".bugle-last")).toHaveCount(0);
});

test("your own message: the link stays, and other links don't get in", async ({ page }) => {
  await open(page, { send: "vessel" });
  await page.click("#bugle-message summary");
  await page.fill("#bugle-text", "Cheers from the Carp! Today: {headline}");
  await expect(page.locator("#bugle-preview")).toHaveText("/vessel /shout Cheers from the Carp! Today: Brigands ask for their hats back https://barnacle.here/bugle/abc234");
  await page.fill("#bugle-text", "Go to evil.example/x");
  await expect(page.locator("#bugle-note")).toContainText("Other links and commands can't be in the message.");
  await expect(page.locator("#bugle-preview")).toHaveText("/vessel /shout Go to evilexamplex https://barnacle.here/bugle/abc234");
  await page.fill("#bugle-text", "Cheers! {headline}");
  await page.click("#bugle-message button:text-is(\"Save\")");
  await expect(page.locator("#bugle-text")).toBeHidden();
  await expect(page.locator("#bugle-status")).toHaveText("Saved. That's the message from now on.");
  await append(page, CHAT, battle + "[21:00:00] Pengybr is dividing the booty.\n");
  await expect.poll(async () => (await typed(page, "bugle")).map((c: any) => c.command), { timeout: 15000 }).toEqual([{ kind: "bugle", channel: "vessel", text: "Cheers! Brigands ask for their hats back", code: "abc234" }]);
  await page.click('.tabs [data-tab="pillage"]');
  await page.click("#bugle-message summary");
  await page.click("#bugle >> text=Back to Barney's words");
  await expect(page.locator("#bugle-text")).toHaveValue(/^Extra, extra!/);
  await page.click("#bugle-message button:text-is(\"Save\")");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_bugle")!))).toEqual({ send: "vessel" });
});

test("a message goes out only once it's saved, and Cancel leaves the old one", async ({ page }) => {
  await open(page, { send: "crew", text: "Old words. {headline}" });
  const box = page.locator("#bugle-text"), title = page.locator("#bugle-message summary"), save = page.locator("#bugle-message button:text-is(\"Save\")");
  await title.click();
  await expect(title).toHaveText("Change the message");
  await box.fill("Half a mess");
  await expect(title).toHaveText("Change the message (not saved yet)");
  await append(page, CHAT, battle + "[21:00:00] Pengybr is dividing the booty.\n");
  await expect.poll(async () => (await typed(page, "bugle")).map((c: any) => c.command.text), { timeout: 15000 }).toEqual(["Old words. Brigands ask for their hats back"]);
  await page.click('.tabs [data-tab="pillage"]');
  await expect(box).toHaveValue("Half a mess"); // the card was drawn again meanwhile, and it's still there
  await page.click("#bugle-message button:text-is(\"Cancel\")");
  await expect(box).toBeHidden(); await expect(title).toHaveText("Change the message");
  await title.click(); await expect(box).toHaveValue("Old words. {headline}");
  await save.click(); await expect(box).toBeHidden(); await expect(page.locator("#bugle-status")).toHaveText("");
});

test("after an Atlantis hunt too, with the chests once they're counted", async ({ page }) => {
  await open(page, { send: "crew" }, { files: { [CHAT]: "[20:00:00] Going aboard the Hot Carp...\n" } });
  await toMode(page, "smh");
  await append(page, CHAT, "[20:01:00] This vessel is now Exploring the Sunken Oracle of the Far Sea.\n[20:20:00] Ye have taken aboard 3 sunken boxes and 1 ancient locker!\n[20:21:00] Ye received 4,000 pieces of eight from treasure recently hauled aboard!\n");
  await page.waitForTimeout(1500);
  await append(page, CHAT, "[21:00:00] Pengybr is dividing the booty.\n");
  await expect.poll(async () => (await typed(page, "bugle")).length, { timeout: 15000 }).toBe(1);
  expect((await sent(page))[0].facts).toMatchObject({ kind: "atlantis", segments: 1, citadels: 1, boxes: null });
  await page.click('.tabs [data-tab="hunt"]');
  await expect(page.locator("#tab-hunt #bugle")).toBeVisible();
  await page.evaluate(() => { (document.getElementById("booty-card") as HTMLDetailsElement).open = true; });
  await page.fill("#booty-sunken", "40");
  await page.click("#booty-form button.primary");
  await expect.poll(async () => (await sent(page)).at(-1).facts.boxes).toEqual({ sunken: 40, ancient: 0, ante: 0 });
  expect(await typed(page, "bugle")).toHaveLength(1);
});

test("fits a 280 px docked window", async ({ page }) => {
  await page.setViewportSize({ width: 280, height: 900 });
  await open(page, null);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(280);
  await page.click("#bugle >> text=I'll copy the link myself");
  await page.click("#bugle-message summary");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(280);
});
