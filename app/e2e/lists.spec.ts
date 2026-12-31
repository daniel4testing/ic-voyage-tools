// Blocklists: your own list (on this PC, works signed out), sharing it by invitation, and joining others'.
import { expect, test } from "@playwright/test";
import { PENGYBR, append, calls, fakeNative, type FakeList } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x";
const base = { windows: [PENGYBR], files: { [CHAT]: "[19:00:00] Going aboard the Hot Carp...\n" }, settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1" } };
const api = async (page: any, method?: string) => (await calls(page, "lists_api")).filter((c: any) => !method || c.method === method);

test("My list works without signing in: add a pirate, get warned, edit it", async ({ page }) => {
  await fakeNative(page, base);
  await page.goto("/");
  await page.waitForTimeout(1200);
  await expect(page.locator("#lists-rows li").first()).toContainText("0 pirates · only on this PC");
  await page.click("#add-block-btn");
  await expect(page.locator("#bf-list-row")).toBeHidden(); // only one list to pick
  await page.fill("#bf-pirate", "saltbilge");
  await page.fill("#bf-reason", "Left mid-pillage");
  await page.click("#bf-save");
  await expect(page.locator("#toast")).toContainText("Saltbilge is on My list.");
  await expect(page.locator("#lists-rows li").first()).toContainText("1 pirate · only on this PC");
  await append(page, CHAT, "[19:10:00] Saltbilge has come aboard.\n");
  const card = page.locator("#alerts li").first();
  await expect(card).toContainText("Left mid-pillage");
  await expect(card).toContainText("On My list");
  expect(await api(page)).toHaveLength(0); // signed out: nothing sent anywhere
});

test("share your list: invitation link, a new link, names only, and stop sharing", async ({ page }) => {
  await fakeNative(page, { ...base, signedIn: true, blocklist: [{ pirate: "Saltbilge", ocean: "Emerald", reason: "Left mid-pillage" }, { pirate: "Tidewalker", ocean: "Cerulean", reason: "Spam" }] });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click("#lists-manage-btn");
  await expect(page.locator("#lm-about")).toContainText("kept only on this PC");
  await expect(page.locator("#lm-rows tr")).toHaveCount(2);
  await page.locator("#lm-share button", { hasText: "Share this list" }).click();
  await expect(page.locator("#lists-msg")).toContainText("Shared.");
  const sent = (await api(page, "POST")).find((c: any) => c.path === "/api/lists");
  expect(JSON.parse(sent.json)).toMatchObject({ name: "Pengybr's list", showReasons: true, entries: [{ pirate: "Saltbilge" }, { pirate: "Tidewalker" }] });
  const link = page.locator("#lm-share input[type=text]").first();
  await expect(link).toHaveValue(/^https:\/\/lists\.example\/l\/INVITE1/);
  await expect(page.locator("#lists-rows li").first()).toContainText("shared by invitation");
  // A new link
  const before = await link.inputValue();
  await page.locator("#lm-share button", { hasText: "Make a new link" }).click();
  await expect(link).not.toHaveValue(before);
  // Names only
  await page.locator("#lm-share label", { hasText: "Show the reasons" }).locator("input").uncheck();
  await expect.poll(async () => (await api(page, "POST")).some((c: any) => c.path.endsWith("/settings") && JSON.parse(c.json).showReasons === false)).toBe(true);
  // Edits now go to the shared copy
  await page.click("#add-block-btn");
  await page.fill("#bf-pirate", "Grimbilge");
  await page.fill("#bf-reason", "Steals");
  await page.click("#bf-save");
  await expect.poll(async () => (await api(page, "POST")).some((c: any) => c.path.endsWith("/change") && JSON.parse(c.json).pirate === "Grimbilge")).toBe(true);
  // Stop sharing: the online copy is deleted; the list stays on this PC
  await page.locator("#lm-share button", { hasText: "Stop sharing" }).click();
  await expect(page.locator("#lists-msg")).toContainText("only on this PC now");
  expect((await api(page, "DELETE")).length).toBe(1);
  await expect(page.locator("#lists-rows li").first()).toContainText("3 pirates · only on this PC");
});

const icList = (role: FakeList["role"], joined: boolean): FakeList => ({
  id: "S1", name: "IC blocklist", owner: "Pengy", role, showReasons: false, invite: "https://lists.example/l/ICINVITE123456", joined, version: 1,
  entries: [{ pirate: "Grimbilge", ocean: "Emerald", reason: "Secret reason", by: "Annabelle" }], members: [],
});

test("join a list by invitation: warned about its pirates, names only, can't edit; switch off and leave", async ({ page }) => {
  await fakeNative(page, { ...base, signedIn: true, sharedLists: [icList("member", false)] });
  await page.goto("/");
  await page.waitForTimeout(1200);
  await page.click("#lists-join-btn");
  await page.fill("#join-link", "https://lists.example/l/ICINVITE123456");
  await page.click("#join-go");
  await expect(page.locator("#lists-msg")).toContainText('You joined "IC blocklist"');
  await expect(page.locator("#lists-rows li").nth(1)).toContainText("1 pirate · by Pengy");
  await append(page, CHAT, "[19:10:00] Grimbilge has come aboard.\n");
  const card = page.locator("#alerts li").first();
  await expect(card).toContainText("On IC blocklist");
  await expect(card).toContainText("shares names only"); // no reason shown
  await expect(card).not.toContainText("Secret reason");
  await expect(card.getByRole("button", { name: /Remove from/ })).toHaveCount(0); // members can't edit
  // Switch it off: no longer counted
  await page.locator("#lists-rows li").nth(1).locator("input[type=checkbox]").uncheck();
  await expect(page.locator("#lists-rows li").nth(1)).toContainText("off");
  // Leave
  await page.click("#lists-manage-btn");
  await page.selectOption("#lm-list", "S1");
  await expect(page.locator("#lm-about")).toContainText("Shared by someone who says they're Pengy. The owner shows names only");
  await expect(page.locator("#lm-rows tr").first()).toContainText("(hidden by the owner)");
  await page.locator("#lm-share button", { hasText: "Leave this list" }).click();
  await expect(page.locator("#lists-msg")).toContainText('You left "IC blocklist"');
  await expect(page.locator("#lists-rows li")).toHaveCount(1);
  // A wrong link is explained
  await page.click("#lists-join-btn");
  await page.fill("#join-link", "https://lists.example/l/nope");
  await page.click("#join-go");
  await expect(page.locator("#lists-msg")).toContainText("doesn't work");
});

test("editors can add to a shared list, picking it in the form", async ({ page }) => {
  await fakeNative(page, { ...base, signedIn: true, sharedLists: [icList("editor", true)] });
  await page.goto("/");
  await page.waitForTimeout(1500);
  await page.click("#add-block-btn");
  await expect(page.locator("#bf-list-row")).toBeVisible();
  await page.selectOption("#bf-list", "S1");
  await page.fill("#bf-pirate", "Quillfin");
  await page.fill("#bf-reason", "Afk all pillage");
  await page.click("#bf-save");
  await expect(page.locator("#toast")).toContainText("Quillfin is on IC blocklist.");
  await expect(page.locator("#lists-rows li").nth(1)).toContainText("2 pirates");
  await page.click("#add-block-btn");
  await expect(page.locator("#bf-list")).toHaveValue("S1"); // remembers the last list used
});
