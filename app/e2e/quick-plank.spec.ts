// 1.7: Plank on the Crew tab (under Block), and "Add and plank" in the Add form. Both ask for a second click.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const P = "C:\\logs\\Pengybr_emerald_x";
const world = {
  windows: [PENGYBR],
  signedIn: true,
  blocklist: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Stole from the hold." }],
  files: { [P]: "[19:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": P }), ivt_checklist_hidden: "1" },
};
const planks = async (page: Page) => (await calls(page, "game_command")).filter((c: any) => c.command.kind === "plank");
const row = (page: Page, pirate: string) => page.locator("#crew-rows tr", { hasText: pirate });

async function open(page: Page, extra = {}) {
  await page.clock.install();
  await fakeNative(page, { ...world, ...extra });
  await page.goto("/");
  await page.clock.runFor(1500);
  await append(page, P, "[19:02:05] Sickbilge has come aboard.\n[19:03:00] Marrowind has come aboard.\n");
  await page.clock.runFor(1500);
}

test("Crew: Plank asks once more, then planks, and the game confirms it", async ({ page }) => {
  await open(page);
  await page.click("[data-tab=crew]");
  await expect(row(page, "Sickbilge").getByRole("button")).toHaveText(["Block", "Plank"]);
  await row(page, "Sickbilge").getByRole("button", { name: "Plank" }).dblclick(); // a double-click is one click
  await expect(row(page, "Sickbilge").getByRole("button").nth(1)).toHaveText("Sure?");
  expect(await planks(page)).toHaveLength(0);
  // Clicking another pirate's Plank asks about them instead
  await page.clock.runFor(500);
  await row(page, "Marrowind").getByRole("button", { name: "Plank" }).click();
  await expect(row(page, "Sickbilge").getByRole("button").nth(1)).toHaveText("Plank");
  // No second click: it goes back by itself
  await page.clock.runFor(4100);
  await expect(row(page, "Marrowind").getByRole("button").nth(1)).toHaveText("Plank");
  expect(await planks(page)).toHaveLength(0);

  await row(page, "Sickbilge").getByRole("button", { name: "Plank" }).click();
  await page.clock.runFor(500);
  await row(page, "Sickbilge").getByRole("button", { name: "Sure?" }).click();
  await expect(row(page, "Sickbilge").getByRole("button").nth(1)).toHaveText("Planking…");
  await expect(row(page, "Sickbilge").getByRole("button").nth(1)).toBeDisabled();
  expect(await planks(page)).toMatchObject([{ command: { kind: "plank", pirate: "Sickbilge" }, bringToFront: true, pirate: "Pengybr" }]);
  await append(page, P, "[19:04:00] Pengybr forced Sickbilge to walk the plank.\n");
  await page.clock.runFor(1500);
  await expect(row(page, "Sickbilge")).toHaveCount(0);
  await expect(page.locator("#crew-gone-title")).toHaveText("Left or planked (1)");
  // Planking doesn't list them
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_mylist")!).entries.length)).toBe(1);
  // Back aboard: a fresh row
  await append(page, P, "[19:05:00] Sickbilge has come aboard.\n");
  await page.clock.runFor(1500);
  await expect(row(page, "Sickbilge").getByRole("button")).toHaveText(["Block", "Plank"]);
});

test("Crew: a plank the game doesn't confirm says so, then the note goes", async ({ page }) => {
  await open(page);
  await page.click("[data-tab=crew]");
  await row(page, "Sickbilge").getByRole("button", { name: "Plank" }).click();
  await page.clock.runFor(500);
  await row(page, "Sickbilge").getByRole("button", { name: "Sure?" }).click();
  await expect(row(page, "Sickbilge").getByRole("button").nth(1)).toHaveText("Planking…");
  await page.clock.runFor(19_000);
  await expect(row(page, "Sickbilge")).toContainText("The game didn't confirm the plank");
  await expect(row(page, "Sickbilge").getByRole("button").nth(1)).toHaveText("Plank");
  await page.clock.runFor(65_000);
  await expect(row(page, "Sickbilge")).not.toContainText("The game didn't confirm");
});

test("Crew: a blocklisted pirate has only Plank, and their warning follows it", async ({ page }) => {
  await open(page);
  await append(page, P, "[19:04:00] Grimbilge has come aboard.\n");
  await page.clock.runFor(1500);
  await page.click("[data-tab=crew]");
  await expect(row(page, "Grimbilge").getByRole("button")).toHaveText(["Plank"]);
  await row(page, "Grimbilge").getByRole("button").click();
  await page.clock.runFor(500);
  await row(page, "Grimbilge").getByRole("button").click();
  await expect(row(page, "Grimbilge").getByRole("button")).toHaveText("Planking…");
  await page.click("[data-tab=warnings]");
  await expect(page.locator("#alerts li")).toContainText("Plank sent, waiting for the game to confirm");
  expect(await planks(page)).toHaveLength(1);
});

test("Crew: blocking someone who just boarded doesn't auto-plank them", async ({ page }) => {
  await open(page, { settings: { ...world.settings, ivt_autoplank: "on" } });
  await page.click("[data-tab=crew]");
  await row(page, "Sickbilge").getByRole("button", { name: "Block" }).click();
  await expect(row(page, "Sickbilge")).toContainText("Blocked from the Crew tab");
  await page.clock.runFor(90_000);
  expect(await planks(page)).toHaveLength(0);
});

test("Add and plank: lists them and planks on the second click", async ({ page }) => {
  await open(page);
  await page.click("[data-tab=warnings]");
  await page.click("#add-block-btn");
  await page.fill("#bf-pirate", "sickbilge");
  await page.click("#bf-plank");
  await expect(page.locator("#bf-error")).toContainText("reason"); // the same checks as Add
  await page.fill("#bf-reason", "Left mid-pillage");
  // Another ocean: can't plank there, and nothing is saved
  await page.selectOption("#bf-ocean", "Meridian");
  await page.click("#bf-plank");
  await expect(page.locator("#bf-error")).toContainText("You're on the Emerald ocean");
  await page.selectOption("#bf-ocean", "Emerald");
  await page.click("#bf-plank");
  await expect(page.locator("#bf-plank")).toHaveText("Sure? Click again");
  await page.fill("#bf-reason", "Left mid-pillage twice"); // changing something asks again
  await expect(page.locator("#bf-plank")).toHaveText("Add and plank");
  await page.click("#bf-plank");
  expect(await planks(page)).toHaveLength(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_mylist")!).entries.length)).toBe(1);
  await page.clock.runFor(500);
  await page.click("#bf-plank");
  await expect(page.locator("#block-form")).toBeHidden();
  await expect.poll(async () => (await planks(page)).length).toBe(1);
  expect((await planks(page))[0]).toMatchObject({ command: { kind: "plank", pirate: "Sickbilge" } });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_mylist")!).entries.at(-1))).toMatchObject({ pirate: "Sickbilge", ocean: "Emerald", reason: "Left mid-pillage twice" });
  await append(page, P, "[19:04:00] Pengybr forced Sickbilge to walk the plank.\n");
  await page.clock.runFor(1500);
  await expect(page.locator("#toast")).toContainText("Sickbilge: Walked the plank (by Pengybr)");
});

test("Add and plank needs the game open", async ({ page }) => {
  await open(page, { windows: [] });
  await page.click("[data-tab=warnings]");
  await page.click("#add-block-btn");
  await page.fill("#bf-pirate", "Sickbilge");
  await page.fill("#bf-reason", "Left mid-pillage");
  await page.click("#bf-plank");
  await expect(page.locator("#bf-error")).toContainText("Open Puzzle Pirates to plank someone");
  await expect(page.locator("#bf-plank")).toHaveText("Add and plank");
});

for (const width of [360, 280]) {
  test(`the new buttons fit at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 640 });
    await open(page);
    await append(page, P, "[19:04:00] Grimbilge has come aboard.\n");
    await page.clock.runFor(1500);
    await page.click("[data-tab=crew]");
    await row(page, "Marrowind").getByRole("button", { name: "Block" }).click();
    await row(page, "Sickbilge").getByRole("button", { name: "Plank" }).click();
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    expect(await fits()).toBe(true);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/crew-${width}.png` });
    await page.click("[data-tab=warnings]");
    await page.click("#add-block-btn");
    await page.fill("#bf-pirate", "Sickbilge");
    await page.fill("#bf-reason", "Left mid-pillage");
    expect(await fits()).toBe(true);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/form-${width}.png` });
  });
}
