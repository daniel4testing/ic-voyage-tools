// 1.9: Barnacle on a phone or tablet: linking from Settings, the pillage on barnacle.here/live (the page's own files), and taps
// that go back. The server between them is a small stand-in here (the real one: worker/test/live.test.ts); the locks are real.
import { expect, test, type BrowserContext, type Page, type WebSocketRoute } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { PENGYBR, append, fakeNative } from "./fake-native";

const CHAT = "C:\\logs\\Pengybr_emerald_x", SHOTS = process.env.LIVE_SHOTS;
let site: Server, SITE = "";
test.beforeAll(async () => {
  site = createServer((req, res) => {
    const path = new URL(req.url!, "http://x").pathname, file = new URL(`../../worker/help-site${path === "/live" ? "/live/app.html" : path}`, import.meta.url);
    if (!existsSync(file)) return void res.writeHead(404).end();
    const type = { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", png: "image/png", woff2: "font/woff2" }[file.pathname.split(".").pop()!];
    res.writeHead(200, { "content-type": type ?? "", "Content-Security-Policy": `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self' ws://${req.headers.host}; base-uri 'none'; form-action 'none'` }).end(readFileSync(file));
  });
  await new Promise<void>((ok) => { site.listen(0, "127.0.0.1", ok); });
  SITE = `http://127.0.0.1:${(site.address() as { port: number }).port}`;
});
test.afterAll(() => { site.close(); });

/** The rooms: the app's side through its native calls, the page's side through its WebSocket. */
class Rooms {
  slots: Record<string, string> = {}; phones: { room: string; id: string; ws: WebSocketRoute }[] = []; passed: string[] = [];
  constructor(private app: Page) {}
  private tell = (slot: string, payload: object) => this.app.evaluate(([slot, p]) => (window as any).__deliver("live", { slot, ...(p as object) }), [slot, payload] as const).catch(() => {});
  private here = (room: string) => { for (const [slot, r] of Object.entries(this.slots)) if (r === room) void this.tell(slot, { text: JSON.stringify({ phones: this.phones.filter((p) => p.room === room).map((p) => p.id) }) }); };
  pc(room: string, on: boolean) { for (const p of this.phones) if (p.room === room) p.ws.send(JSON.stringify({ pc: on })); }
  async native(cmd: string, a: any) {
    if (cmd === "live_open") { this.slots[a.slot] = a.room; await this.tell(a.slot, { up: true }); this.here(a.room); this.pc(a.room, true); }
    if (cmd === "live_close" && this.slots[a.slot]) { const r = this.slots[a.slot]; delete this.slots[a.slot]; this.pc(r, false); }
    if (cmd === "live_send") { const { to, m } = JSON.parse(a.text); this.passed.push(a.text); for (const p of this.phones) if (p.room === this.slots[a.slot] && p.id === to) p.ws.send(JSON.stringify({ m })); }
  }
  async page(ctx: BrowserContext) {
    await ctx.routeWebSocket(/\/live\/ws/, (ws) => {
      const q = new URL(ws.url()).searchParams, me = { room: q.get("room")!, id: q.get("id")!, ws };
      this.phones.push(me);
      ws.onMessage((m) => {
        if (m === "ping") return ws.send("pong");
        this.passed.push(String(m));
        for (const [slot, r] of Object.entries(this.slots)) if (r === me.room) void this.tell(slot, { text: JSON.stringify({ from: me.id, m }) });
      });
      ws.onClose(() => { this.phones = this.phones.filter((p) => p !== me); this.here(me.room); });
      ws.send(JSON.stringify({ pc: Object.values(this.slots).includes(me.room) }));
      this.here(me.room);
    });
    return ctx.newPage();
  }
}
const clock = (back = 0) => new Date(Date.now() - back * 60_000).toTimeString().slice(0, 8);
const typed = (app: Page) => app.evaluate(() => ((window as any).__typed ?? []).map((t: any) => t.command));
async function start(app: Page, settings: Record<string, string> = {}) {
  const errors: string[] = [], rooms = new Rooms(app);
  app.on("pageerror", (e) => errors.push(String(e)));
  await app.exposeFunction("__live", (cmd: string, a: unknown) => rooms.native(cmd, a));
  const at = clock(25);
  await fakeNative(app, { windows: [PENGYBR], blocklist: [{ pirate: "Grimbarrel", ocean: "Emerald", reason: "Left mid-fight" }],
    files: { [CHAT]: [`[${at}] Going aboard the Cunning Whiting...`, `[${at}] Hannahmae has come aboard.`, `[${at}] Reddan has come aboard.`, `[${at}] This vessel is now Pillaging, Average to Hard Brigands and Barbarians.`, ""].join("\n") },
    settings: { ivt_log_paths: JSON.stringify({ "pengybr@emerald": CHAT }), ivt_checklist_hidden: "1", ivt_auto_plank: "0", ...settings } });
  await app.goto("/");
  await app.waitForTimeout(1200); // the log's first reading
  return { rooms, errors };
}
async function battle(app: Page) {
  const say = (t: string) => append(app, CHAT, `[${clock()}] ${t}\n`);
  await say("You intercepted the War Frigate 'Gluttonous Halibut'!");
  for (const who of ["Hannahmae", "Hannahmae", "Reddan"]) await say(`${who} swings a devious blow against Wild Dagger, jarring some treasure loose!`);
  await say("The victors plundered 50,000 pieces of eight and 10 units of goods from the defeated vessel.");
  await say("Ye received 1000 pieces of eight as your initial cut of the booty!");
}
const shot = async (page: Page, name: string) => { if (SHOTS) { await page.locator("#toast").evaluate((t) => { (t as HTMLElement).hidden = true; }); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
async function link(app: Page, phone: Page) {
  await app.click('.tabs [data-tab="settings"]');
  await app.click("#live-link");
  if (SHOTS) await app.locator("#live-code").evaluate((e) => e.closest("dl")!.scrollIntoView()).then(() => app.screenshot({ path: `${SHOTS}/pc-code.png` }));
  await phone.goto(`${SITE}/live#${await app.locator("#live-code-text").textContent()}`);
  await expect(phone.locator("#state")).toHaveText("Live");
}

test("a phone is linked with the code, shows the pillage, and its taps pay and talk", async ({ page: app, browser }) => {
  const { rooms, errors } = await start(app), ctx = await browser.newContext({ viewport: { width: 393, height: 780 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true }), phone = await rooms.page(ctx);
  phone.on("pageerror", (e) => errors.push(String(e)));
  await link(app, phone);
  expect(phone.url()).toBe(`${SITE}/live`); // the code doesn't stay in the address
  await expect(app.locator("#live-phones")).toContainText("Connected now");
  await expect(app.locator("#live-code")).toBeHidden();
  await expect(app.locator("#live-banner")).toContainText(/new device was linked to Barnacle: Computer, at .* Is it yours/);
  await app.reload(); // it asks until it's answered
  await expect(phone.locator("#state")).toHaveText("Live");
  if (SHOTS) await app.screenshot({ path: `${SHOTS}/pc-notice.png` });
  await app.click("#live-banner-ok");
  await expect(app.locator("#live-banner")).toBeHidden();
  await app.click('.tabs [data-tab="settings"]');
  await battle(app);
  await expect(phone.locator("#page")).toContainText("Gluttonous Halibut");
  await expect(phone.locator("#page")).toContainText("1 won, 0 lost");
  await expect(phone.locator("#page")).toContainText("Hannahmae");
  // Nothing but looking until it's ticked on the PC
  await expect(phone.getByRole("button", { name: /^Pay / })).toHaveCount(0);
  await expect(phone.getByText("To pay from here, tick")).toBeVisible();
  await app.check("#live-pay");
  await app.check("#live-say");
  await phone.getByRole("button", { name: "Pay Hannahmae" }).click();
  await expect(phone.locator("#ask")).toContainText("Pay Hannahmae?");
  expect(await typed(app)).toEqual([]); // the first tap only asks
  await shot(phone, "phone-pay");
  await phone.locator("#ask button").first().click();
  await expect.poll(() => typed(app)).toMatchObject([{ kind: "pay", pirate: "Hannahmae" }]);
  const { amount } = (await typed(app))[0];
  await expect(phone.getByRole("button", { name: "Stop paying" })).toBeVisible();
  await append(app, CHAT, `[${clock()}] Success: ${amount.toLocaleString("en-US")} pieces of eight sent to Hannahmae.\n`);
  await expect(phone.locator("#page")).toContainText("Paid");
  await expect(phone.locator("#toast")).toContainText("1 paid");
  await expect(app.locator("#live-did")).toContainText("1 paid");
  // Saying something
  await phone.locator("#tabs").getByRole("button", { name: "Say" }).click();
  await shot(phone, "phone-say");
  await phone.fill("#words", "Don’t board yet…");
  await phone.getByRole("button", { name: "Say it" }).click();
  await expect.poll(async () => (await typed(app)).at(-1)).toEqual({ kind: "say", text: "Don't board yet..." });
  await expect(phone.getByRole("button", { name: "Sending…" }).first()).toBeDisabled();
  await append(app, CHAT, `[${clock()}] Pengybr says, "Don't board yet..."\n`);
  await expect(phone.locator("#toast")).toHaveText(`Said "Don't board yet..."`);
  await expect(phone.locator("#words")).toHaveValue("");
  await phone.fill("#words", "/pay Thief 5000");
  await expect(phone.getByRole("button", { name: "Say it" })).toBeDisabled();
  await phone.locator("#tabs").getByRole("button", { name: "Pillage" }).click();
  await shot(phone, "phone-pillage");
  // The server saw none of it
  expect(rooms.passed.length).toBeGreaterThan(5);
  expect(rooms.passed.join(" ")).not.toMatch(/Hannahmae|Halibut|board|pay/);
  // It stays linked, until it's unlinked on the PC
  await phone.reload();
  await expect(phone.locator("#page")).toContainText("Gluttonous Halibut");
  await app.locator("#live-phones button").click();
  await expect(phone.locator("#page")).toContainText("unlinked in Barnacle");
  expect(await phone.evaluate(() => localStorage.getItem("barnacle_live"))).toBeNull();
  expect(errors).toEqual([]);
  await ctx.close();
});

test("nothing is typed from a phone while nobody's at the PC, or with another program in front; a warning can plank", async ({ page: app, browser }) => {
  const { rooms, errors } = await start(app), ctx = await browser.newContext({ viewport: { width: 393, height: 780 }, hasTouch: true }), phone = await rooms.page(ctx);
  await link(app, phone);
  await app.check("#live-say");
  const tabs = phone.locator("#tabs");
  await append(app, CHAT, `[${clock()}] Grimbarrel has come aboard.\n`);
  await expect(tabs.locator(".badge")).toHaveText("1");
  await tabs.getByRole("button", { name: /Warnings/ }).click();
  await expect(phone.locator("#page")).toContainText("Left mid-fight");
  await shot(phone, "phone-warning");
  await app.evaluate(() => { (window as any).__idle = 400; });
  await expect(phone.locator("#state")).toHaveText("Watching only");
  await expect(phone.getByRole("button", { name: "Plank…" })).toBeDisabled();
  await app.evaluate(() => { (window as any).__idle = 0; });
  await expect(phone.locator("#state")).toHaveText("Live");
  await phone.getByRole("button", { name: "Plank…" }).click();
  await phone.getByRole("button", { name: "Plank them" }).click();
  await expect.poll(() => typed(app)).toEqual([{ kind: "plank", pirate: "Grimbarrel" }]);
  expect(await app.evaluate(() => (window as any).__calls.filter(([c, a]: any) => c === "game_command" && a.bringToFront).length)).toBe(0);
  await phone.waitForTimeout(500);
  // The PC goes: what was last seen stays, and nothing can be tapped
  await tabs.getByRole("button", { name: "Say" }).click();
  rooms.pc(rooms.slots.live, false);
  await expect(phone.locator("#state")).toHaveText("PC not here");
  await expect(phone.getByRole("button", { name: "Swords up!" })).toBeDisabled();
  expect(errors).toEqual([]);
  await ctx.close();
});

test("an old or wrong code says so, and an iPad shows everything at once", async ({ page: app, browser }) => {
  test.setTimeout(90_000);
  const { rooms, errors } = await start(app), ctx = await browser.newContext({ viewport: { width: 1180, height: 780 }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true }), pad = await rooms.page(ctx);
  await pad.goto(`${SITE}/live`);
  await pad.fill("#code", "ABC");
  await pad.getByRole("button", { name: "Link this device" }).click();
  await expect(pad.getByRole("alert")).toContainText("isn't the whole code");
  await pad.clock.install();
  await pad.fill("#code", "abcd efgh jkmn pqrs tuvw");
  await pad.getByRole("button", { name: "Link this device" }).click();
  await expect(pad.locator("#page")).toContainText("Looking for your PC");
  await pad.clock.runFor(16_000);
  await expect(pad.getByRole("alert")).toContainText("doesn't work any more");
  await link(app, pad);
  await app.check("#live-pay");
  await app.check("#live-say");
  await battle(app);
  await append(app, CHAT, `[${clock()}] Grimbarrel has come aboard.\n`);
  for (const text of ["Gluttonous Halibut", "Hannahmae", "Left mid-fight", "Say to the ship", "Swords up!"]) await expect(pad.getByText(text).first()).toBeVisible();
  await expect(pad.locator("#tabs")).toBeHidden();
  await shot(pad, "ipad-landscape");
  if (SHOTS) { await pad.setViewportSize({ width: 820, height: 1106 }); await shot(pad, "ipad-portrait"); await pad.setViewportSize({ width: 1180, height: 780 }); await app.screenshot({ path: `${SHOTS}/pc-linked.png` }); }
  expect(await pad.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  // A name being typed isn't lost when news comes in
  await pad.locator("#words").click();
  await pad.keyboard.type("Hold ");
  await append(app, CHAT, `[${clock()}] You have been intercepted by the Sloop 'Sad Herring'!\n`);
  await expect(pad.getByText("Sad Herring").first()).toBeVisible();
  await pad.keyboard.type("fast");
  await expect(pad.locator("#words")).toHaveValue("Hold fast");
  // The PC's power goes, and nobody tells the page
  await app.close();
  await pad.waitForTimeout(500); // its last words arrive first
  await pad.clock.runFor(45_000);
  await expect(pad.locator("#state")).toHaveText("PC not here");
  expect(errors).toEqual([]);
  await ctx.close();
});

test("two devices at most, one code each, and one that isn't yours is unlinked from the notice", async ({ page: app, browser }) => {
  const { rooms, errors } = await start(app), one = await browser.newContext(), two = await browser.newContext(), phone = await rooms.page(one), pad = await rooms.page(two);
  // Both scan the same code: only one is linked
  await app.click('.tabs [data-tab="settings"]');
  await app.click("#live-link");
  await expect(app.locator("#live-code")).toContainText("Only scan it with your own phone");
  const code = await app.locator("#live-code-text").textContent();
  await Promise.all([phone, pad].map((p) => p.goto(`${SITE}/live#${code}`)));
  await expect(app.locator("#live-phones li")).toHaveCount(1);
  const live = async (p: Page) => (await p.locator("#state").textContent()) === "Live";
  await expect.poll(async () => [await live(phone), await live(pad)].filter(Boolean).length).toBe(1);
  await app.waitForTimeout(1500);
  expect([await live(phone), await live(pad)].filter(Boolean)).toHaveLength(1);
  const [late, first] = (await live(phone)) ? [pad, phone] : [phone, pad];
  await app.click("#live-banner-ok");
  await expect(late.getByRole("alert")).toContainText("doesn't work any more", { timeout: 20_000 });
  // Its own code works, both are live, and a third has no place
  await link(app, late);
  await expect(first.locator("#state")).toHaveText("Live");
  await expect(app.locator("#live-phones li")).toHaveCount(2);
  await app.click("#live-link");
  await expect(app.locator("#live-msg")).toContainText("Unlink one first");
  await expect(app.locator("#live-code")).toBeHidden();
  // The notice is on every tab, and unlinks the new one only
  await app.click('.tabs [data-tab="pillage"]');
  await app.getByRole("button", { name: "Unlink it" }).click();
  await expect(late.locator("#page")).toContainText("unlinked in Barnacle");
  await expect(app.locator("#live-banner")).toBeHidden();
  await expect(first.locator("#state")).toHaveText("Live");
  expect(errors).toEqual([]);
  await one.close(); await two.close();
});
