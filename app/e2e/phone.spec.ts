// Shoppe notifications on a phone (2.0): the switches in Barnacle for Business, what the main window sends, and
// barnacle.here/phone itself (the Worker's own files, from a small server here). Every shoppe is made up.
import { expect, test, type Page } from "@playwright/test";
import { createServer, type Server } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { fakeNative } from "./fake-native";

// The small headless browser that Playwright picks by itself has no notifications, so these need the whole one
test.use({ channel: "chromium" });

const HOUR = 3_600_000, server = (page: Page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("__phone") ?? "{}"));
const seed = (page: Page, more: object = {}) => page.evaluate(async (more) => {
  const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open("barnacle-business", 4); r.onupgradeneeded = () => { r.result.createObjectStore("shared", { keyPath: "id" }); r.result.createObjectStore("goals", { keyPath: "id" }); r.result.createObjectStore("ledger", { keyPath: "id" }); r.result.createObjectStore("shoppes", { keyPath: "id" }); r.result.createObjectStore("staff", { keyPath: "id" }); r.result.createObjectStore("usual", { keyPath: "item" }); }; r.onsuccess = () => ok(r.result); });
  const soon = new Date(); soon.setHours(0, 0, 0, 0); soon.setDate(soon.getDate() + 2);
  const line = (item: string, sell: number | null) => ({ item, have: 500, sell, buy: 3, use: null, min: 0, max: 0 }), t = db.transaction(["shoppes", "staff"], "readwrite");
  t.objectStore("shoppes").put({ id: "1", ocean: "emerald", name: "Test Forge", trade: "Iron monger", size: "shoppe", island: "Admiral Island", role: "owner", owner: "", managers: [], notes: "my secret note", wages: { basic: 10, skilled: 20, expert: 30 }, throughput: null, rent: 7654, rentDue: soon.getTime(), stock: [line("Large cannon balls", 4321), line("Iron", null)], stockAt: Date.now(), coffers: 98765, orders: [], ordersAt: null, ordersTotal: 0, reminders: [], needs: [], changedAt: 1, ...more });
  t.objectStore("staff").put({ id: "h", ocean: "emerald", pirate: "Goodmate", badge: { dusts: soon.getTime() }, jobs: [{ shoppe: "1" }], crafts: { "Iron monger": { level: "expert", renewBy: soon.getTime() } }, changedAt: 1 });
  await new Promise((ok) => { t.oncomplete = ok; });
  db.close();
}, more);

test("switched on, only names and dates are sent; a phone is linked with a code, and switching off deletes it all", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await fakeNative(page, { signedIn: true, settings: { ivt_business_window: "pengybr@emerald" } });
  await page.goto("/business.html");
  await seed(page);
  await page.reload();
  const tab = page.locator(".bz-nav [data-page=phone]"), button = (name: string | RegExp) => page.locator("#page").getByRole("button", { name });
  await tab.click();
  await expect(page.locator("#page")).toContainText("Never coffers, prices, orders or notes");
  expect(await server(page)).toEqual({}); // nothing before it's switched on
  await button("Switch it on").click();
  await expect(page.locator("#page")).toContainText("None yet.");
  const { data } = (await server(page)).saved;
  expect(data).toMatchObject({ rent: [{ shoppe: "Test Forge" }], staff: [{ pirate: "Goodmate", what: "badge" }, { pirate: "Goodmate", what: "labor", puzzle: "Blacksmithing" }], watch: [], sold: false, cheaper: false });
  await page.getByLabel("Something of yours sold out").check();
  await expect.poll(async () => (await server(page)).saved.data.watch).toEqual([{ ocean: "emerald", island: "Admiral Island", shoppe: "Test Forge", items: ["Large cannon balls"] }]);
  await page.getByLabel("Time").selectOption("18");
  await expect.poll(async () => (await server(page)).saved.hour).toBe(18);
  expect(JSON.stringify((await server(page)).saved)).not.toMatch(/98765|4321|7654|secret/);
  await button("Link a phone").click();
  await expect(page.locator(".ph-code")).toHaveText("K7Q2-M9XD");
  await page.evaluate(() => { const f = JSON.parse(sessionStorage.getItem("__phone")!); f.phones = [{ id: "p", label: "iPhone", addedAt: 1_766_500_000 }]; sessionStorage.setItem("__phone", JSON.stringify(f)); });
  await expect(page.locator("#undo")).toContainText("Your phone is linked.", { timeout: 10_000 });
  await expect(page.locator(".ph-code")).toHaveCount(0);
  await button("Switch it off and delete").click();
  await button("Press again").click();
  await expect(button("Switch it on")).toBeVisible();
  expect(await server(page)).toMatchObject({ on: false, saved: null });
  expect(errors).toEqual([]);
});

test("the main window tells what's new once, and stops when it was switched off elsewhere", async ({ page }) => {
  await fakeNative(page, { signedIn: true, settings: { ivt_phone: JSON.stringify({ on: true }), ivt_checklist_hidden: "1" } });
  await page.clock.install();
  await page.goto("/");
  await page.evaluate(() => sessionStorage.setItem("__phone", JSON.stringify({ on: true, phones: [], saved: null, told: [] })));
  await seed(page, { coffers: 100_000, ordersAt: 0 });
  await page.clock.runFor(31_000);
  await expect.poll(async () => (await server(page)).saved?.data.rent).toHaveLength(1);
  // Orders read now, one of them ready in an hour
  await seed(page, { coffers: 100_000, ordersAt: await page.evaluate(() => Date.now()), orders: [{ buyer: "A", item: "Iron", qty: 1, last: "", ready: "1 hour", escrow: 1 }, { buyer: "A", item: "Iron", qty: 1, last: "", ready: "A long time", escrow: 1 }] });
  await page.clock.runFor(11 * 60_000);
  expect((await server(page)).told).toEqual([]);
  await page.clock.runFor(HOUR);
  await expect.poll(async () => (await server(page)).told).toEqual([{ title: "1 order ready", body: "At Test Forge, going by when Barnacle last read them." }]);
  await page.clock.runFor(HOUR);
  expect((await server(page)).told).toHaveLength(1);
  await page.evaluate(() => { const f = JSON.parse(sessionStorage.getItem("__phone")!); f.on = false; f.saved = null; sessionStorage.setItem("__phone", JSON.stringify(f)); });
  await seed(page, { name: "Renamed Forge" });
  await page.clock.runFor(11 * 60_000);
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ivt_phone")!).on)).toBe(false);
  expect((await server(page)).saved).toBeNull();
});

test("a shoppe that's being set up tells nothing, and nothing comes when it's done either", async ({ page }) => {
  await fakeNative(page, { signedIn: true, settings: { ivt_phone: JSON.stringify({ on: true }), ivt_checklist_hidden: "1" } });
  await page.clock.install();
  await page.goto("/");
  await page.evaluate(() => sessionStorage.setItem("__phone", JSON.stringify({ on: true, phones: [], saved: null, told: [] })));
  await page.clock.runFor(31_000);
  await expect.poll(async () => (await server(page)).saved).not.toBeNull(); // no shoppes yet
  // Added now, with orders that are ready
  const orders = (n: number) => Array.from({ length: n }, () => ({ buyer: "A", item: "Iron", qty: 1, last: "", ready: "Ready", escrow: 1 })), now = () => page.evaluate(() => Date.now());
  await seed(page, { coffers: 100_000, ordersAt: await now(), changedAt: await now(), orders: orders(2) });
  await page.clock.runFor(11 * 60_000);
  await expect.poll(async () => (await server(page)).saved.data.rent).toHaveLength(1);
  await page.clock.runFor(2 * HOUR);
  expect((await server(page)).told).toEqual([]);
  // From then on there's news again
  await seed(page, { coffers: 100_000, ordersAt: await now(), orders: orders(3) });
  await page.clock.runFor(11 * 60_000);
  await expect.poll(async () => (await server(page)).told).toHaveLength(1);
});

test.describe("barnacle.here/phone", () => {
  let site: Server, base = "", asked: { what: string; body: any }[] = [];
  test.beforeAll(async () => {
    site = createServer((req, res) => {
      const path = new URL(req.url!, "http://x").pathname, reply = (status: number, type: string, body: string | Buffer) => { res.writeHead(status, { "content-type": type, "Service-Worker-Allowed": "/phone", "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'" }); res.end(body); };
      if (path === "/phone/api/key") return reply(200, "application/json", JSON.stringify({ key: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8" }));
      if (path.startsWith("/phone/api/")) {
        let text = "";
        req.on("data", (d) => { text += d; }).on("end", () => {
          const body = JSON.parse(text), what = path.slice("/phone/api/".length);
          asked.push({ what, body });
          if (what === "link" && body.code !== "K7Q2-M9XD") return reply(400, "application/json", JSON.stringify({ error: "That code isn't right, or it has run out." }));
          reply(200, "application/json", JSON.stringify(what === "status" ? { linked: true } : { ok: true }));
        });
        return;
      }
      const file = new URL(`../../worker/help-site${path === "/phone" ? "/phone/app.html" : path}`, import.meta.url), ext = file.pathname.split(".").pop()!;
      if (!existsSync(file)) return reply(404, "text/plain", "no");
      reply(200, { html: "text/html", js: "text/javascript", css: "text/css", svg: "image/svg+xml", png: "image/png", woff2: "font/woff2", webmanifest: "application/manifest+json" }[ext] ?? "text/plain", readFileSync(file));
    });
    await new Promise<void>((ok) => { site.listen(0, "127.0.0.1", ok); });
    base = `http://localhost:${(site.address() as { port: number }).port}`;
  });
  test.afterAll(() => { site.close(); });
  test.beforeEach(() => { asked = []; });

  /** This browser can't reach a push service here, so the subscription itself is made up. */
  const fakePush = (page: Page) => page.addInitScript(() => {
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/x", unsubscribe: async () => { sessionStorage.removeItem("sub"); return true; }, toJSON: () => ({ endpoint: "https://fcm.googleapis.com/fcm/send/x", keys: { p256dh: "p", auth: "a" } }) };
    PushManager.prototype.getSubscription = async () => (sessionStorage.getItem("sub") ? sub : null) as never;
    PushManager.prototype.subscribe = async () => { sessionStorage.setItem("sub", "1"); return sub as never; };
  });

  test("the code links it, a wrong one says so, and it can be unlinked", async ({ page, context }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => { if (m.type() === "error" && !/400/.test(m.text())) errors.push(m.text()); });
    await context.grantPermissions(["notifications"], { origin: base });
    await fakePush(page);
    await page.setViewportSize({ width: 390, height: 780 });
    await page.goto(`${base}/phone`);
    const go = page.getByRole("button", { name: "Link this phone" }), code = page.getByLabel("The code from your PC");
    await code.fill("K7");
    await go.click();
    await expect(page.getByRole("alert")).toContainText("8 letters and numbers");
    await code.fill("AAAA-AAAA");
    await go.click();
    await expect(page.getByRole("alert")).toContainText("isn't right");
    await code.fill("K7Q2-M9XD");
    await go.click();
    await expect(page.locator("main")).toContainText("This phone is linked");
    expect(asked.at(-1)).toEqual({ what: "link", body: { code: "K7Q2-M9XD", endpoint: "https://fcm.googleapis.com/fcm/send/x", p256dh: "p", auth: "a" } });
    await page.reload();
    await page.getByRole("button", { name: "Send me a test" }).click();
    await expect(page.getByRole("status")).toContainText("Sent.");
    await page.getByRole("button", { name: "Unlink this phone" }).click();
    await page.getByRole("button", { name: "Tap again" }).click();
    await expect(code).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(errors).toEqual([]);
  });
  test("a notification that arrives is shown", async ({ page, context }) => {
    await context.grantPermissions(["notifications"], { origin: base });
    await page.goto(`${base}/phone`);
    await expect(page.getByLabel("The code from your PC")).toBeVisible();
    // A push that comes before the service worker is running is dropped, by the browser
    await expect.poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state)).toBe("activated");
    const cdp = await context.newCDPSession(page), id = new Promise<string>((ok) => cdp.on("ServiceWorker.workerRegistrationUpdated", (e: any) => { if (e.registrations[0]) ok(e.registrations[0].registrationId); }));
    await cdp.send("ServiceWorker.enable");
    const registrationId = await id, shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body]));
    // A busy test machine sometimes drops the made-up push, so it's sent again until it shows. With the same tag there's still only one.
    await expect.poll(async () => {
      await cdp.send("ServiceWorker.deliverPushMessage", { origin: base, registrationId, data: JSON.stringify({ title: "Rent today", body: "Test Forge.", tag: "day" }) });
      await page.waitForTimeout(500);
      return shown();
    }, { timeout: 20_000 }).toEqual([["Rent today", "Test Forge."]]);
  });
  test("on an iPhone it explains the Home Screen first", async ({ browser }) => {
    const page = await browser.newPage({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1" });
    await page.goto(`${base}/phone`);
    await expect(page.locator("main")).toContainText("Add to Home Screen");
    await page.close();
  });
});
