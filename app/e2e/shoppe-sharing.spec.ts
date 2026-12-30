// A shoppe two people run together (2.0): Ann shares it, Bob joins with the invite, and both see the same. Each has a browser
// of their own, with the main window and the shoppe window open; the server between them is a small stand-in for the Worker.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { INVENTORY, PRICES, drawGame } from "./business-seed";
import { fakeNative } from "./fake-native";

test.use({ actionTimeout: 10_000 });

/** The Worker's rules are tested in worker/test/shared-shoppes.test.ts. This only keeps what it's sent, and shows it. */
function server() {
  type Shoppe = { id: string; owner: string; parts: Record<string, { version: number; data: string }>; people: { user: string; id: string; name: string; joinedAt: number }[]; invite: { code: string; key: string } | null };
  const all: Shoppe[] = [], out = { all, down: false, saves: 0 };
  const api = (user: string) => async (a: { path: string; method: string; body: any }) => {
    const reply = (status: number, data: unknown) => ({ status, body: JSON.stringify(data), etag: null }), [first = "", what = ""] = a.path.split("/").slice(3), b = a.body;
    if (out.down) throw "error sending request";
    const mine = all.filter((s) => s.people.some((p) => p.user === user)), join = (s: Shoppe, name: string) => { s.people = [...s.people.filter((p) => p.user !== user), { user, id: `p${user}`, name, joinedAt: 1_766_500_000 }]; };
    if (!first) return reply(200, { account: `account-${user}`, shoppes: mine.map((s) => ({ id: s.id, owner: s.owner === user, versions: Object.fromEntries(Object.entries(s.parts).map(([k, v]) => [k, v.version])), people: s.people.map((p) => ({ id: p.id, name: p.name, owner: p.user === s.owner, you: p.user === user, joinedAt: p.joinedAt })) })) });
    if (first === "new") { const s: Shoppe = { id: `00000000-0000-0000-0000-00000000000${all.length}`, owner: user, parts: { shoppe: { version: 1, data: b.data } }, people: [], invite: null }; join(s, b.name); all.push(s); return reply(200, { id: s.id }); }
    if (first === "join") {
      const s = all.find((x) => x.invite?.code === b.code);
      if (!s) return reply(404, { error: "That invite isn't right, was already used, or has run out. Ask for a new one." });
      const { key } = s.invite!;
      if (b.name) { join(s, b.name); s.invite = null; }
      return reply(200, { id: s.id, key });
    }
    const s = mine.find((x) => x.id === first);
    if (!s) return reply(404, { error: "This shoppe isn't shared with you any more.", gone: true });
    if (a.method === "GET") return reply(200, s.parts[what] ?? { version: 0, data: null });
    if (what === "save") { const had = s.parts[b.part]?.version ?? 0; if (had !== b.version) return reply(409, { error: "Somebody else saved first.", again: true }); s.parts[b.part] = { version: had + 1, data: b.data }; out.saves++; return reply(200, { version: had + 1 }); }
    if (what === "name") { join(s, b.name); return reply(200, { ok: true }); }
    if (what === "invite") { s.invite = { code: b.code, key: b.key }; return reply(200, { until: Math.floor(Date.now() / 1000) + 604_800 }); }
    if (what === "remove") { s.people = s.people.filter((p) => p.id !== b.id); return reply(200, { ok: true }); }
    if (what === "leave") { if (s.owner === user) all.splice(all.indexOf(s), 1); else s.people = s.people.filter((p) => p.user !== user); return reply(200, { ok: true }); }
    return reply(404, { error: "not_found" });
  };
  return { ...out, set: (down: boolean) => { out.down = down; }, count: () => out.saves, api };
}
type Server = ReturnType<typeof server>;

async function pirate(browser: Browser, s: Server, name: string, signedIn = true) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] }), errors: string[] = [];
  await context.exposeFunction("__shoppesApi", s.api(name));
  const page = await context.newPage(), home = await context.newPage();
  for (const p of [home, page]) { p.on("pageerror", (e) => errors.push(String(e))); await fakeNative(p, { signedIn, settings: { ivt_business_window: `${name}@emerald`, ivt_checklist_hidden: "1", ivt_seen_business: "1" } }); }
  await home.goto("/");
  await page.goto("/business.html");
  await expect(page.locator("body[data-ready]")).toBeAttached();
  const button = (n: string | RegExp) => page.locator("#page").getByRole("button", { name: n, exact: typeof n === "string" });
  const add = async (shoppe: string, trade: string) => {
    await button("Add a shoppe").or(button("Add shoppe")).click();
    await page.getByLabel("Name", { exact: true }).fill(shoppe); await page.getByLabel("Type", { exact: true }).last().selectOption(trade); await page.getByLabel("Island", { exact: true }).fill("Admiral Island");
    await button("Add it").or(button("Save")).first().click();
    await expect(page.locator(".bz-title h1")).toContainText(shoppe);
  };
  const paste = (t: string) => page.evaluate((t) => { const d = new DataTransfer(); d.setData("text/plain", t); document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true })); }, t);
  const tab = (t: string) => page.locator(".bz-tabs").getByRole("button", { name: t }).click();
  const look = async () => { await tab("Sharing"); await button("Look now").click(); };
  return { page, home, button, add, paste, tab, look, errors, close: () => context.close() };
}
type Pirate = Awaited<ReturnType<typeof pirate>>;
async function share(p: Pirate) { await p.tab("Sharing"); await p.button("Share this shoppe").click(); await expect(p.page.locator(".sh-link")).toContainText("barnacle.here/join#"); return (await p.page.locator(".sh-link").textContent())!; }
async function join(p: Pirate, invite: string) { await p.button("Join a shoppe").click(); await p.page.getByLabel("Invite code or link").fill(invite); await p.button("Join it").click(); }

test("shared with an invite: both see the same shoppe, and what either changes", async ({ browser }) => {
  test.slow();
  const s = server(), ann = await pirate(browser, s, "ann"), bob = await pirate(browser, s, "bob");
  await ann.add("Test Forge", "Iron monger");
  await ann.paste(PRICES); await ann.paste(INVENTORY);
  await expect(ann.page.locator("#undo")).toContainText("Test Forge");
  // A name with -East or -West in it once kept everybody from joining
  await ann.tab("Staff"); await ann.button("Add staff").first().click(); await ann.page.getByLabel("Pirate", { exact: true }).fill("Testmate-East"); await ann.button("Save").click();
  await expect(ann.page.locator("#page")).toContainText("Testmate-East");
  const invite = await share(ann);
  expect(invite).toMatch(/join#([2-9A-HJ-NP-Z]{4}-){4}[2-9A-HJ-NP-Z]{4}~Test_Forge~Iron_monger~Admiral_Island$/);
  await expect(ann.page.locator(".hp", { hasText: "Who runs it" })).toContainText("Ann (you)");
  // Nothing the server got can be read, and it never saw the code
  const kept = JSON.stringify(s.all);
  expect(kept).not.toMatch(/Test Forge|120500|Ann"|Iron/);
  expect(kept).not.toContain(invite.split("#")[1]);
  expect(s.all[0].parts.shoppe.data).not.toBe("");

  await join(bob, `Come run it with me: ${invite}`);
  await expect(bob.page.locator("#undo")).toContainText("Test Forge is on your list");
  await expect(bob.page.locator(".bz-title h1")).toContainText("you manage it");
  await expect(bob.page.locator(".shared-top")).toContainText("Updated just now by");
  await expect(bob.page.locator(".ov")).toContainText("120,500");
  await bob.tab("Staff"); await expect(bob.page.locator("#page")).toContainText("Testmate-East"); await bob.tab("Overview");
  // Bob adds a pirate and a note; Ann sees both, with who did it
  await bob.button("notes").or(bob.page.locator("[data-k=notes]")).first().click();
  await bob.page.locator("textarea").fill("Buy iron on Mondays");
  await bob.button("Save").click();
  await expect.poll(() => s.all[0].parts.shoppe.version, { timeout: 15_000 }).toBeGreaterThan(2);
  await ann.look();
  await expect(ann.page.locator(".hp", { hasText: "Latest changes" })).toContainText("Bobchanged the notes", { timeout: 10_000 });
  await expect(ann.page.locator(".hp", { hasText: "Who runs it" })).toContainText("Bob");
  await ann.tab("Overview");
  await expect(ann.page.locator(".note")).toHaveText("Buy iron on Mondays");
  await ann.button("‹ All shoppes").click();
  await expect(ann.page.locator(".shop-shared")).toHaveText(["Shared with Bob", "Updated just now by Bob"]);
  // The code worked once
  await bob.button("‹ All shoppes").click();
  await join(bob, invite);
  await expect(bob.page.getByRole("alert")).toContainText("already used");
  await bob.button("Cancel").click();
  // Both windows quiet: nothing goes back and forth
  await ann.page.waitForTimeout(6000);
  const saves = s.count();
  await ann.page.waitForTimeout(6000);
  expect(s.count()).toBe(saves);
  expect([...ann.errors, ...bob.errors]).toEqual([]);
  await ann.close(); await bob.close();
});

test("beside the game: who brought each page up to date last, and Barney doesn't ask for it again", async ({ browser }) => {
  test.slow();
  const s = server(), ann = await pirate(browser, s, "ann"), bob = await pirate(browser, s, "bob"), slow = { timeout: 40_000 };
  await ann.add("Test Forge", "Iron monger");
  const invite = await share(ann);
  await join(bob, invite);
  await expect(bob.page.locator("#undo")).toContainText("Test Forge is on your list");
  await ann.paste(INVENTORY);
  await expect(ann.page.locator("#undo")).toContainText("What's in the hold");
  await expect.poll(() => s.all[0].parts.shoppe.version, { timeout: 15_000 }).toBeGreaterThan(2);
  // Bob walks in: it looks for what the others did right then
  const beside = async (p: Pirate, more = {}) => {
    await p.page.evaluate(() => { (window as any).__beside = "docked"; });
    await p.page.click("#watch");
    await p.page.setViewportSize({ width: 340, height: 900 });
    await drawGame(p.page, { shoppe: "Test Forge", trade: "Iron Monger", owner: "Ann", managers: ["Bob"], tax: ["Weekly tax:", "7,250", "Due in 5 days."], ...more });
    return (name: string) => p.page.locator("#beside .beside-steps > li", { has: p.page.locator(`b:text-matches("^${name}")`) });
  };
  const step = await beside(bob, { wages: { pay: ["21", "34", "8"], charge: ["35", "45", "60"] } });
  await expect(step("Inventory").locator(".by.theirs")).toHaveText("Updated just now by Ann", slow);
  await expect(step("Prices").locator(".by")).toHaveCount(0);
  await expect(step("Wages")).toContainText("Read just now", slow);
  await expect(step("Wages").locator(".by")).toHaveCount(0);
  // Ann sees that the wages are done, and by whom
  await ann.look();
  await expect(ann.page.locator(".hp", { hasText: "Latest changes" })).toContainText("Bob", { timeout: 15_000 });
  const hers = await beside(ann);
  await expect(hers("Wages").locator(".by.theirs")).toContainText("by Bob", slow);
  await expect(hers("Inventory")).toContainText("just now"); // what she did herself says so as before
  await expect(hers("Inventory").locator(".by")).toHaveCount(0);
  if (process.env.SHOTS) { await ann.page.screenshot({ path: `${process.env.SHOTS}/beside-ann.png` }); await bob.page.screenshot({ path: `${process.env.SHOTS}/beside-bob.png` }); }
  // Nothing goes back and forth
  await ann.page.waitForTimeout(6000);
  const saves = s.count();
  await ann.page.waitForTimeout(6000);
  expect(s.count()).toBe(saves);
  expect([...ann.errors, ...bob.errors]).toEqual([]);
  await ann.close(); await bob.close();
});

test("the copy somebody had becomes one with it, leaving keeps it, and a removed manager is told", async ({ browser }) => {
  test.slow();
  const s = server(), ann = await pirate(browser, s, "ann"), bob = await pirate(browser, s, "bob");
  await ann.add("Test Forge", "Iron monger");
  await ann.paste(INVENTORY);
  await bob.add("Test Forge", "Iron monger");
  await bob.page.locator("[data-k=notes]").click(); await bob.page.locator("textarea").fill("Written by Bob"); await bob.button("Save").click();
  const invite = await share(ann);
  await bob.button("‹ All shoppes").click();
  await join(bob, invite);
  await expect(bob.page.locator("#undo")).toContainText("the copy you had are one now");
  await expect(bob.page.locator(".ov")).toContainText("120,500");
  await expect(bob.page.locator(".note")).toHaveText("Written by Bob");
  await bob.button("‹ All shoppes").click();
  await expect(bob.page.locator(".shop")).toHaveCount(1);
  await ann.look();
  await ann.tab("Overview");
  await expect(ann.page.locator(".note")).toHaveText("Written by Bob", { timeout: 10_000 });
  // It can't be deleted by a slip while it's shared
  await bob.page.getByRole("button", { name: "Delete Test Forge" }).click();
  await expect(bob.page.locator("#undo")).toContainText("Leave it here first");
  // Ann takes Bob off
  await ann.tab("Sharing");
  await ann.button("Remove").click(); await ann.button("Click again to remove them").click();
  await expect(ann.page.locator("#undo")).toContainText("Bob doesn't see what changes");
  await bob.button("Look now").click();
  await expect(bob.page.locator("#page")).toContainText("It isn't shared any more", { timeout: 10_000 });
  await bob.button("OK").click();
  await expect(bob.button("Share this shoppe")).toBeVisible();
  // And stops: the server forgets it, and Ann keeps hers
  await ann.button("Stop sharing").click(); await ann.button("Click again to stop sharing it").click();
  await expect(ann.button("Share this shoppe")).toBeVisible();
  expect(s.all).toEqual([]);
  await ann.tab("Overview");
  await expect(ann.page.locator(".note")).toHaveText("Written by Bob");
  expect([...ann.errors, ...bob.errors]).toEqual([]);
  await ann.close(); await bob.close();
});

test("without a connection nothing is lost: both people's changes meet afterwards", async ({ browser }) => {
  test.slow();
  const s = server(), ann = await pirate(browser, s, "ann"), bob = await pirate(browser, s, "bob");
  await ann.add("Test Forge", "Iron monger");
  await join(bob, await share(ann));
  await expect(bob.page.locator("#undo")).toContainText("on your list");
  s.set(true);
  await ann.tab("Overview"); await ann.page.locator("[data-k=notes]").click(); await ann.page.locator("textarea").fill("From Ann"); await ann.button("Save").click();
  await bob.tab("Overview"); await bob.paste(INVENTORY);
  await expect(bob.page.locator(".ov")).toContainText("120,500");
  await ann.look();
  await expect(ann.page.locator("#page")).toContainText("couldn't reach the server", { timeout: 15_000 });
  s.set(false);
  await ann.button("Look now").click(); await expect(ann.page.locator("#page")).not.toContainText("couldn't reach the server", { timeout: 15_000 });
  await bob.look(); await expect(bob.page.locator(".hp", { hasText: "Latest changes" })).toContainText("changed the notes", { timeout: 15_000 });
  await bob.tab("Overview"); await expect(bob.page.locator(".note")).toHaveText("From Ann"); await expect(bob.page.locator(".ov")).toContainText("120,500");
  await ann.look(); await expect(ann.page.locator(".hp", { hasText: "Latest changes" })).toContainText("updated the stock and prices", { timeout: 15_000 });
  await ann.tab("Overview"); await expect(ann.page.locator(".ov")).toContainText("120,500"); await expect(ann.page.locator(".note")).toHaveText("From Ann");
  await ann.close(); await bob.close();
});

test("one invite for several shoppes: what works is joined, and what doesn't is named", async ({ browser }) => {
  test.slow();
  const s = server(), ann = await pirate(browser, s, "ann"), bob = await pirate(browser, s, "bob");
  for (const [n, t] of [["Test Forge", "Iron monger"], ["Test Threads", "Tailor"], ["Test Looms", "Weavery"], ["Test Rum", "Distillery"]]) { await ann.add(n, t); await ann.button("‹ All shoppes").click(); }
  const box = (n: string) => ann.page.getByRole("checkbox", { name: n });
  await ann.button("Invite somebody").click();
  await ann.button("Make the invite").click();
  await expect(ann.page.getByRole("alert")).toContainText("Pick the shoppes first");
  await ann.button("Pick all of them").click();
  await box("Test Rum").uncheck();
  if (process.env.SHOTS) await ann.page.screenshot({ path: `${process.env.SHOTS}/pick.png` });
  await ann.button("Make an invite for 3 shoppes").click();
  const link = ann.page.locator(".sh-link");
  await expect(link).toContainText("barnacle.here/join#", { timeout: 20_000 });
  if (process.env.SHOTS) await ann.page.screenshot({ path: `${process.env.SHOTS}/made.png` });
  const invite = (await link.textContent())!;
  expect(s.all).toHaveLength(3);
  expect(JSON.stringify(s.all)).not.toMatch(/Forge|Threads|Looms/); // the server doesn't get the names
  await ann.button("Done").click();
  await expect(ann.page.locator(".shop", { hasText: "Test Rum" })).not.toContainText("Shared");
  await expect(ann.page.locator(".shop", { hasText: "Test Forge" })).toContainText("Shared, nobody joined yet");
  // One of them is taken back before Bob gets to it
  s.all[1].invite = null;
  await bob.button("Join a shoppe").click();
  await bob.page.getByLabel("Invite code or link").fill(`For you: ${invite}`);
  await expect(bob.page.locator(".sh-for li")).toHaveCount(3);
  await expect(bob.page.locator(".sh-for")).toContainText("Test Forge Iron monger, Admiral Island");
  if (process.env.SHOTS) await bob.page.screenshot({ path: `${process.env.SHOTS}/join.png` });
  await bob.button("Join it").click();
  await expect(bob.page.getByRole("alert")).toContainText(/Test (Forge|Threads|Looms): That invite isn't right/, { timeout: 20_000 });
  await expect(bob.page.locator("#page")).toContainText("You're in 2 of them");
  if (process.env.SHOTS) await bob.page.screenshot({ path: `${process.env.SHOTS}/some.png` });
  await bob.button("OK").click();
  await expect(bob.page.locator(".shop")).toHaveCount(2);
  if (process.env.SHOTS) { await bob.page.screenshot({ path: `${process.env.SHOTS}/cards.png` }); await bob.button("Open").first().click(); await bob.page.screenshot({ path: `${process.env.SHOTS}/top.png` }); }
  // Bob can't invite to what Ann shares
  await expect(bob.button("Invite somebody")).toHaveCount(0);
  for (const width of [700, 480]) { await ann.button("Invite somebody").click(); await ann.page.setViewportSize({ width, height: 860 }); expect(await ann.page.evaluate(() => document.documentElement.scrollWidth - innerWidth), String(width)).toBeLessThanOrEqual(0); await ann.button("Cancel").click(); }
  expect([...ann.errors, ...bob.errors]).toEqual([]);
  await ann.close(); await bob.close();
});

test("signed out it asks for Discord; the page is whole at any width", async ({ browser }) => {
  const s = server(), ann = await pirate(browser, s, "ann", false);
  await ann.add("Test Forge", "Iron monger");
  await ann.tab("Sharing");
  await expect(ann.button("Sign in with Discord")).toBeVisible();
  expect(s.all).toEqual([]);
  for (const width of [1180, 700, 480]) { await ann.page.setViewportSize({ width, height: 860 }); expect(await ann.page.evaluate(() => document.documentElement.scrollWidth - innerWidth), String(width)).toBeLessThanOrEqual(0); }
  await ann.close();
});

test("barnacle.here/join shows the code, and says so when there's none", async ({ page }) => {
  const site = new URL("../../docs/site/", import.meta.url), type: Record<string, string> = { html: "text/html", css: "text/css", js: "text/javascript", svg: "image/svg+xml" }, asked: string[] = [];
  const web = createServer((q, r) => {
    asked.push(q.url!);
    const f = new URL(`.${q.url === "/join" ? "/join/page.html" : q.url}`, site);
    if (!existsSync(f)) { r.statusCode = 404; return void r.end(); }
    r.setHeader("Content-Type", type[f.pathname.split(".").pop()!] ?? "application/octet-stream"); r.end(readFileSync(f));
  });
  await new Promise<void>((ok) => web.listen(0, ok));
  const at = `http://localhost:${(web.address() as { port: number }).port}/join`;
  await page.goto(`${at}#ABCD-EFGH-JKLM-NPQR-2345`);
  await expect(page.locator("#code")).toHaveText("ABCD-EFGH-JKLM-NPQR-2345");
  await expect(page.locator("#none")).toBeHidden();
  expect(asked.join()).not.toMatch(/ABCD/);
  await expect(page.locator("#shoppes")).toBeHidden(); // an invite from before it said which shoppe it is
  await page.goto(`${at}#ABCD-EFGH-JKLM-NPQR-2345~Bob%27s_Forge~Iron_monger_stall~Admiral_Island`);
  await expect(page.locator("#shoppes")).toHaveText("Bob's ForgeIron monger stall · Admiral Island");
  await expect(page.locator("#code")).toHaveText("ABCD-EFGH-JKLM-NPQR-2345");
  await expect(page.getByRole("link", { name: "Open Barnacle" })).toHaveAttribute("href", "barnacle://join#ABCD-EFGH-JKLM-NPQR-2345~Bob%27s_Forge~Iron_monger_stall~Admiral_Island");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/page1.png`, fullPage: true });
  await page.goto(`${at}#ABCD-EFGH-JKLM-NPQR-2345~%3Cb%3EForge~Tailor~Admiral_Island,ABCD-EFGH-JKLM-NPQR-2346~Test_Rum~Distillery~Admiral_Island`);
  await expect(page.locator("#has-title")).toHaveText("You're invited to 2 shoppes");
  await expect(page.locator("#shoppes")).toContainText("<b>Forge");
  await expect(page.locator("#code")).toBeHidden();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/page2.png`, fullPage: true });
  expect(asked.join()).not.toMatch(/ABCD|Forge|Rum/);
  await page.goto(`${at}#ABCD`); await page.reload();
  await expect(page.locator("#none")).toBeVisible();
  await expect(page.locator("#has")).toBeHidden();
  await page.setViewportSize({ width: 360, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  web.close();
});

test("Open Barnacle on the invite's page fills in the form, and joins nothing by itself", async ({ browser }) => {
  const s = server(), bob = await pirate(browser, s, "bob"), code = "ABCD-EFGH-JKLM-NPQR-2345";
  await bob.home.evaluate((c) => { const g = window as any, was = g.__TAURI_INTERNALS__.invoke; g.__TAURI_INTERNALS__.invoke = (cmd: string, a: unknown, o: unknown) => (cmd === "take_invite" ? Promise.resolve(`#${c}~Test_Forge~Iron_monger~Admiral_Island`) : was(cmd, a, o)); g.__deliver("invite", null); }, code);
  await expect(bob.page.getByLabel("Invite code or link")).toHaveValue(new RegExp(code));
  await expect(bob.page.locator(".sh-for")).toHaveText("Test Forge Iron monger, Admiral Island");
  await expect(bob.button("Join it")).toBeEnabled();
  expect(await bob.home.evaluate(() => (window as any).__calls.some(([c]: [string]) => c === "open_business_window"))).toBe(true);
  expect(s.all).toEqual([]);
  expect(bob.errors).toEqual([]);
  await bob.close();
});
