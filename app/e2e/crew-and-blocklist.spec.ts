// The Crew panel, and changing the blocklist from the app.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative } from "./fake-native";

const P = "C:\\logs\\Pengybr_emerald_x";
const world = {
  windows: [PENGYBR],
  signedIn: true,
  blocklist: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Stole from the hold." }],
  files: { [P]: "[19:00:00] Going aboard the Hot Carp...\n" },
  settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": P }) },
};

test("crew panel lists crew and jobbers, leavers and planks, and blocklisted pirates", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, P, "[19:01:00] Marrowind has come aboard.\n[19:02:00] Sickbilge has taken a job with 'Midnight Aurora'.\n" +
    "[19:02:05] Sickbilge has come aboard.\n[19:03:00] Grimbilge has come aboard.\n[19:04:00] Marrowind has left the vessel.\n");
  await page.click("[data-tab=crew]");
  await expect(page.locator("#crew-summary")).toContainText("2 aboard on the Hot Carp: 1 crew, 1 jobber");
  await expect(page.locator("#crew-rows tr.listed")).toContainText("On the blocklist: Stole from the hold.");
  await expect(page.locator("#crew-rows")).toContainText("Sickbilge");
  await expect(page.locator("#crew-gone-title")).toHaveText("Left or planked (1)");
});

test("block a pirate from the crew panel, then edit and remove from the warning", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, P, "[19:02:05] Sickbilge has come aboard.\n");
  await page.click("[data-tab=crew]");
  await page.locator("#crew-rows tr", { hasText: "Sickbilge" }).getByRole("button", { name: "Block" }).click();
  // 1.7: straight onto My list with a standard reason, no form
  await expect(page.locator("#block-form")).toBeHidden();
  await expect(page.locator("#toast")).toContainText("Sickbilge is on My list.");
  await expect(page.locator("#crew-rows tr.listed")).toContainText("On the blocklist: Blocked from the Crew tab");
  // Undo takes them off again; Edit reason opens the form for a better one
  await page.locator("#toast").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#crew-rows tr.listed")).toHaveCount(0);
  await page.locator("#crew-rows tr", { hasText: "Sickbilge" }).getByRole("button", { name: "Block" }).click();
  await page.locator("#toast").getByRole("button", { name: "Edit reason" }).click();
  await expect(page.locator("#bf-plank")).toBeHidden();
  await page.fill("#bf-reason", "Left mid-pillage");
  await page.click("#bf-save");
  await expect(page.locator("#toast")).toContainText("Reason updated for Sickbilge");
  // My list is on this PC: the change isn't sent anywhere (only the usual read-only sync of shared lists,
  // and, from 1.5.1, which pirate we play)
  expect((await calls(page, "lists_api")).filter((c: any) => c.method !== "GET" && c.path !== "/api/lists/me")).toHaveLength(0);
  await expect(page.locator("#crew-rows tr.listed")).toContainText("Sickbilge");

  // Sickbilge boards again: the warning names the list, and offers Edit reason and Remove.
  await append(page, P, "[19:10:00] Sickbilge has left the vessel.\n");
  await page.waitForTimeout(1200);
  await append(page, P, "[19:12:00] Sickbilge has come aboard.\n");
  await page.click("[data-tab=warnings]");
  const card = page.locator("#alerts li").first();
  await expect(card).toContainText("Sickbilge");
  await expect(card).toContainText("On My list");
  await card.getByRole("button", { name: "Edit reason" }).click();
  await page.fill("#bf-reason", "Left mid-pillage twice");
  await page.click("#bf-save");
  await expect(page.locator("#toast")).toContainText("Reason updated");
  await card.getByRole("button", { name: "Remove from My list" }).click();
  await expect(page.locator("#toast")).toContainText("removed from My list");
  await page.locator("#toast").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator("#toast")).toContainText("back on My list");
  const mine = await page.evaluate(() => JSON.parse(localStorage.getItem("ivt_mylist")!).entries);
  expect(mine.find((e: any) => e.pirate === "Sickbilge")).toMatchObject({ ocean: "Emerald", reason: "Left mid-pillage twice" });
});

test("Settings is grouped and shows a status line", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.click("[data-tab=settings]");
  await expect(page.locator(".group-title")).toHaveText(["Game & chat log", "Tabs", "Damage counter", "Warnings", "Phone or tablet", "Discord profile", "Discord DMs", "Updates & help", "Account"]);
  await expect(page.locator("#status-line li").first()).toHaveText("Game: Pengybr");
  await expect(page.locator("#status-line li.bad")).toHaveCount(0);
});

test("a planked pirate who comes straight back is warned about again", async ({ page }) => {
  await fakeNative(page, world);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await append(page, P, "[19:03:00] Grimbilge has come aboard.\n[19:03:10] Pengybr forced Grimbilge to walk the plank.\n");
  await expect(page.locator("#alerts li")).toHaveCount(1);
  await append(page, P, "[19:03:20] Grimbilge has come aboard.\n");
  await expect(page.locator("#alerts li")).toHaveCount(2);
  // Newest first: the card shows 19:03 and keeps the full time on hover
  await expect(page.locator("#alerts li").first().locator(".meta")).toHaveAttribute("title", "19:03:20 in game");
});
