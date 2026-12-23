// My page (2.0): the pirate page's editor in its own window, and what the main window does for it.
import { expect, test, type Page } from "@playwright/test";
import { PENGYBR, append, fakeNative } from "./fake-native";
import { seedRuns } from "./history-seed";

const WHO = "pengybr@emerald", CHAT = "C:\\logs\\Pengybr_emerald_x", PHRASE = "Barney the barnacle hums on the mast";
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const saved = (page: Page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("__pages") ?? "[]")[0]);
const say = (page: Page, note: unknown) => page.evaluate((n) => { const c = new BroadcastChannel("barnacle-page"); c.postMessage(n); setTimeout(() => c.close(), 200); }, note);

async function open(page: Page, more: { signedIn?: boolean } = { signedIn: true }) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { settings: { ivt_page_window: WHO }, ...more });
  await page.setViewportSize({ width: 1180, height: 860 });
  await page.goto("/mypage.html");
  await page.evaluate(seedRuns, { count: 30, who: WHO });
  await page.reload();
  await expect(page.locator("body[data-ready]")).toBeAttached();
  return errors;
}
async function claim(page: Page) {
  await button(page, "Make my page").click();
  await expect(page.locator(".phrase")).toHaveText(PHRASE);
  await say(page, { said: PHRASE, who: WHO, at: "21:14:09" });
  await expect(page.locator("#page")).toContainText("Pengybr said it at 21:14.");
  await button(page, "Set up my page").click();
  await expect(page.locator(".preview")).toContainText("Last 30 days");
}

test("a page is made by saying the phrase, and nothing is sent until it's switched on", async ({ page }) => {
  const errors = await open(page);
  await claim(page);
  await page.getByLabel("Motto").fill("One more battle");
  await expect(page.locator(".preview")).toContainText("One more battle");
  await expect(page.locator("#saved")).toHaveText("Saved.");
  expect((await saved(page)).content).toBeNull();
  await page.getByRole("switch").check();
  await expect(page.locator("#saved")).toHaveText("Saved. It's online.");
  const p = await saved(page);
  expect(p.look.motto).toBe("One more battle");
  expect(p.content.month.pillages).toBeGreaterThan(0);
  expect(p.content.mates).toBeUndefined(); // other players' names only when asked for
  await page.reload();
  await expect(page.getByRole("switch")).toBeChecked();
  await page.getByRole("switch").uncheck();
  await expect.poll(async () => (await saved(page)).content).toBeNull();
  expect(errors).toEqual([]);
});

test("sections move with the keys and by dragging, and web addresses stay out of the motto", async ({ page }) => {
  await open(page);
  await claim(page);
  const names = () => page.locator(".order li").allTextContents();
  await page.getByLabel("Move Proudest moments").press("ArrowUp");
  expect((await names())[0]).toContain("Proudest moments");
  const grip = (await page.getByLabel("Move Latest pillages").boundingBox())!, top = (await page.locator(".order li").first().boundingBox())!;
  await page.mouse.move(grip.x + 8, grip.y + 8);
  await page.mouse.down();
  await page.mouse.move(grip.x + 8, top.y + 4, { steps: 12 });
  await page.mouse.up();
  expect((await names())[0]).toContain("Latest pillages");
  await expect.poll(async () => (await saved(page)).look?.order[0]).toBe("latest");
  await page.getByLabel("Motto").fill("see www.example.com");
  await expect(page.locator("#page")).toContainText("No web addresses here");
  await expect(page.locator(".preview")).not.toContainText("example.com");
});

test("a page that couldn't be switched on stays off, and deleting asks twice", async ({ page }) => {
  await open(page);
  await claim(page);
  await page.evaluate(() => { (window as any).__pagesDown = true; });
  await page.getByRole("switch").click();
  await expect(page.locator("#saved")).toHaveText("Something went wrong.");
  await expect(page.getByRole("switch")).not.toBeChecked();
  await button(page, "Delete my page").click();
  expect(await saved(page)).toBeTruthy();
  await page.getByRole("button", { name: /Press again/ }).click();
  await expect(button(page, "Make my page")).toBeVisible();
});

test("two people with the same pirate, and someone who isn't signed in", async ({ page }) => {
  await open(page);
  await page.evaluate(() => { (window as any).__twoClaims = true; });
  await button(page, "Make my page").click();
  await expect(page.locator(".phrase")).toBeVisible();
  await say(page, { said: PHRASE, who: WHO, at: "21:14:09" });
  await expect(page.locator("#page")).toContainText("Two people say Pengybr is theirs");
  await page.evaluate(() => localStorage.removeItem("ivt_token"));
  await page.reload();
  await button(page, "Sign in with Discord").click();
  await say(page, { signedIn: "Sign-in took too long. Try again." });
  await expect(page.locator("#page")).toContainText("took too long");
  await page.evaluate(() => localStorage.setItem("ivt_token", "test-token"));
  await say(page, { signedIn: null });
  await expect(button(page, "Make my page")).toBeVisible();
});

test("the main window hears only the phrase, from the right pirate, and only while it's waited for", async ({ page }) => {
  await fakeNative(page, { windows: [PENGYBR], files: { [CHAT]: "[21:00:00] Going aboard the Hot Carp...\n" }, signedIn: true, settings: { ivt_log_paths: JSON.stringify({ [WHO]: CHAT }), ivt_checklist_hidden: "1" } });
  await page.goto("/");
  await page.evaluate(() => { (window as any).__heard = []; new BroadcastChannel("barnacle-page").onmessage = (e) => (window as any).__heard.push(e.data); });
  const heard = () => page.evaluate(() => (window as any).__heard);
  await page.waitForTimeout(1500);
  await page.evaluate(([who, phrase]) => localStorage.setItem("ivt_page_phrase", JSON.stringify({ who, phrase, until: Date.now() + 60_000 })), [WHO, PHRASE]);
  await append(page, CHAT, `[21:13:00] Marrowind says, "${PHRASE}"\n[21:13:30] Pengybr says, "ahoy"\n`);
  await page.waitForTimeout(1500);
  expect(await heard()).toEqual([]);
  await append(page, CHAT, `[21:14:09] Pengybr says, "${PHRASE}"\n`);
  await expect.poll(heard).toEqual([{ said: PHRASE, who: WHO, at: "21:14:09" }]);
  expect(await page.evaluate(() => localStorage.getItem("ivt_page_phrase"))).toBeNull();
});
