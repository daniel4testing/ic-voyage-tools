// 2.0: pirate pages: the phrase, two claims, what may be shown, switching off, and the page people see. All made up.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db, DbStatement } from "../src/db";
import worker from "../src/index";
import { DEFAULT_LOOK, PICTURES, cleanContent, cleanLook, joinContent, ownWords, pictureFile, type Content, type Look } from "../src/page-view";
import { PHRASE_COLUMNS, newPhrase } from "../src/phrases";
import { cleanup } from "../src/retention";
import { signSession, type Session } from "../src/session";

const SECRET = "session-secret", ADMIN = "100000000000000009", DAY = 86_400_000;
const now = () => Math.floor(Date.now() / 1000);
const ann = { id: "100000000000000002", name: "Ann" }, bob = { id: "100000000000000003", name: "Bob" }, admin = { id: ADMIN, name: "Admin" };
type Person = typeof ann;

function setup() {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => { const r = raw.prepare(sql).run(...params); return { meta: { changes: r.changes } }; },
  });
  const db: Db = { prepare: (sql) => statement(sql), batch: async (all) => { for (const s of all) await s.run(); } };
  const dms: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => { if (String(url).endsWith("/messages")) dms.push(JSON.parse(String(init!.body)).content); return new Response(JSON.stringify({ id: "1" })); });
  const see = async (path: string) => (await worker.fetch(new Request(`https://lists.barnacle.here${path}`, { headers: { Cookie: `ivt_session=${await token(admin, "admin")}` } }), env as never)).text();
  const env = { DB: db, SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN, DISCORD_BOT_TOKEN: "t", ASSETS: { fetch: async () => new Response("nope", { status: 404 }) } };
  const token = (p: Person, kind: Session["kind"]) => signSession({ uid: p.id, name: p.name, exp: now() + 3600, checked: now(), kind }, SECRET);
  const api = async (who: Person | null, method: string, path: string, body?: unknown) => {
    const res = await worker.fetch(new Request(`https://lists.barnacle.here/api/pages${path}`, { method, headers: who ? { Authorization: `Bearer ${await token(who, "app")}` } : {}, body: body === undefined ? undefined : JSON.stringify(body) }), env as never);
    return { status: res.status, data: (await res.json()) as any };
  };
  const claim = async (who: Person, pirate = "Testmate") => {
    const { data } = await api(who, "POST", "/phrase", { ocean: "Emerald", pirate });
    return api(who, "POST", "/claim", { ocean: "Emerald", pirate, said: data.phrase });
  };
  const open = (path: string) => worker.fetch(new Request(`https://barnacle.here${path}`, { redirect: "manual" }), env as never);
  const act = async (fields: Record<string, string>) => {
    const cookie = `ivt_session=${await token(admin, "admin")}`;
    const page = await (await worker.fetch(new Request("https://lists.barnacle.here/admin", { headers: { Cookie: cookie } }), env as never)).text();
    const t = page.match(/name="t" value="(\w+)"/)![1];
    await worker.fetch(new Request("https://lists.barnacle.here/admin/do", { method: "POST", headers: { Cookie: cookie, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ t, sure: "1", ...fields }) }), env as never);
    return page;
  };
  return { raw, db, api, claim, open, act, see, dms };
}
const look = (more: Partial<Look> = {}): Look => ({ ...DEFAULT_LOOK, motto: "One more battle, then we port.", ...more });
const content = (more: Partial<Content> = {}): Content => ({ pc: "pc1", runs: 40, month: { perHour: 32_600, won: 41, battles: 50, kb: 10, pillages: 10 }, ...more });
const mate = { ocean: "Emerald", pirate: "Testmate" };
const save = (o: ReturnType<typeof setup>, who: Person, more: object = {}) => o.api(who, "POST", "/save", { ...mate, on: true, look: look(), content: content(), ...more });
afterEach(() => vi.unstubAllGlobals());

describe("the phrase", () => {
  it("is always about Barney, and there are 120,000", () => {
    expect(PHRASE_COLUMNS.reduce((n, c) => n * new Set(c).size, 1)).toBe(120_000);
    for (let i = 0; i < 50; i++) expect(newPhrase()).toMatch(/^Barney \w+ \w+ \w+ \w+ [\w ]+$/);
    expect(6 + PHRASE_COLUMNS.reduce((n, c) => n + 1 + Math.max(...c.map((w) => w.length)), 0)).toBeLessThanOrEqual(61);
  });
  it("gives the page to who said it, once, and only for five minutes", async () => {
    const o = setup();
    expect((await o.api(null, "POST", "/phrase", mate)).status).toBe(401);
    expect((await o.api(ann, "POST", "/phrase", { ocean: "Emerald", pirate: "Not a name" })).status).toBe(400);
    expect((await o.api(ann, "POST", "/phrase", { ocean: "Atlantis", pirate: "Testmate" })).status).toBe(400);
    const { phrase } = (await o.api(ann, "POST", "/phrase", mate)).data;
    expect((await o.api(ann, "POST", "/claim", { ...mate, said: "hello" })).status).toBe(400);
    expect((await o.api(ann, "POST", "/claim", { ...mate, pirate: "Other", said: phrase })).status).toBe(410);
    expect((await o.api(bob, "POST", "/claim", { ...mate, said: phrase })).status).toBe(410);
    expect((await o.api(ann, "POST", "/claim", { ...mate, said: `  ${phrase.toUpperCase()}!! ` })).data.page).toMatchObject({ key: "emerald/testmate", on: false });
    expect((await o.api(ann, "POST", "/claim", { ...mate, said: phrase })).status).toBe(410);
    const later = (await o.api(ann, "POST", "/phrase", { ...mate, pirate: "Second" })).data.phrase;
    o.raw.prepare("UPDATE pirate_page_phrases SET expires_at = ?").run(now() - 1);
    expect((await o.api(ann, "POST", "/claim", { ...mate, pirate: "Second", said: later })).status).toBe(410);
  });
});

describe("the page", () => {
  it("shows while it's on, and everything on it is deleted when it's off", async () => {
    const o = setup();
    await o.claim(ann);
    expect((await o.open("/emerald/testmate")).status).toBe(404);
    expect((await save(o, ann)).data.page.on).toBe(true);
    const res = await o.open("/emerald/testmate"), html = await res.text();
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'none'");
    for (const has of ["Testmate", "One more battle, then we port.", "82%", "33k", "Download Barnacle", "aren't checked", "/contact?page=emerald/testmate"]) expect(html).toContain(has);
    expect(html).not.toMatch(/Ann|100000000000000002/); // never the Discord name
    expect((await o.open("/Emerald/Testmate")).headers.get("Location")).toBe("https://barnacle.here/emerald/testmate");
    expect((await save(o, ann, { on: false })).data.page).toMatchObject({ on: false, content: null, look: { motto: "One more battle, then we port." } });
    expect((await o.open("/emerald/testmate")).status).toBe(404);
    expect(o.raw.prepare("SELECT content FROM pirate_pages").get()).toEqual({ content: null });
  });
  it("only its owner can change or delete it", async () => {
    const o = setup();
    await o.claim(ann);
    expect((await save(o, bob)).status).toBe(403);
    expect((await o.api(bob, "POST", "/delete", mate)).status).toBe(403);
    expect((await o.api(bob, "GET", "")).data.pages).toEqual([]);
    expect((await o.api(ann, "POST", "/delete", mate)).data.ok).toBe(true);
    expect((await o.api(ann, "GET", "")).data.pages).toEqual([]);
  });
  it("the other addresses on barnacle.here still work, and a missing table is only a missing page", async () => {
    const o = setup();
    expect(await (await o.open("/pillage")).text()).toContain("That page isn't here");
    expect(await (await o.open("/img/pirate/calm.svg")).text()).toContain("That page isn't here");
    o.raw.exec("DROP TABLE pirate_pages");
    expect((await o.open("/emerald/testmate")).status).toBe(404);
  });
  it("a banned account's page doesn't show", async () => {
    const o = setup();
    await o.claim(ann); await save(o, ann);
    o.raw.prepare("INSERT INTO banned_users (user_id, banned_at) VALUES (?, ?)").run(ann.id, now());
    expect((await o.open("/emerald/testmate")).status).toBe(404);
  });
});

describe("two claims on one pirate", () => {
  it("pause the page and tell the admin; settling gives it to one, for good", async () => {
    const o = setup();
    await o.claim(ann); await save(o, ann);
    expect((await o.claim(bob)).data).toEqual({ ok: true, waiting: true });
    await o.claim(bob);
    expect(o.dms.filter((d) => d.includes("Two people claim Testmate"))).toHaveLength(1);
    expect((await o.open("/emerald/testmate")).status).toBe(404);
    expect((await o.api(ann, "POST", "/delete", mate)).status).toBe(409);
    expect((await o.api(bob, "GET", "")).data).toEqual({ pages: [], waiting: ["emerald/testmate"] });
    expect(await o.act({ action: "page-settle", id: "emerald/testmate", user: bob.id })).toContain("Two people claim these pirates");
    expect((await o.api(ann, "GET", "")).data.pages).toEqual([]);
    expect((await o.api(bob, "GET", "")).data.pages[0]).toMatchObject({ on: false, paused: false, look: null, content: null }); // none of Ann's
    expect((await o.api(ann, "POST", "/phrase", mate)).status).toBe(409);
  });
  it("the owner can keep it, and nobody can hold up many pages", async () => {
    const o = setup();
    for (const p of ["One", "Two", "Three"]) await o.claim(ann, p);
    expect([(await o.claim(bob, "One")).status, (await o.claim(bob, "Two")).status, (await o.claim(bob, "Three")).status]).toEqual([200, 200, 409]);
    await o.act({ action: "page-settle", id: "emerald/one", user: ann.id });
    expect((await o.api(ann, "GET", "")).data.pages.find((p: any) => p.key === "emerald/one")).toMatchObject({ paused: false });
    expect((await o.api(bob, "GET", "")).data.waiting).toEqual(["emerald/two"]);
  });
});

it("the admin takes a page down, and its owner can't bring it back by deleting it", async () => {
  const o = setup();
  await o.claim(ann); await save(o, ann);
  await o.act({ action: "page-down", id: "emerald/testmate" });
  expect((await o.open("/emerald/testmate")).status).toBe(404);
  expect((await save(o, ann)).status).toBe(403);
  await o.api(ann, "POST", "/delete", mate);
  expect((await o.api(ann, "GET", "")).data.pages[0]).toMatchObject({ takenDown: true });
  await o.act({ action: "page-allow", id: "emerald/testmate" });
  expect((await save(o, ann)).status).toBe(200);
});

describe("what the admin can do with a page", () => {
  it("changes its address, never to one that's somebody else's", async () => {
    const o = setup(), key = "emerald/testmate", move = (address: string) => o.act({ action: "page-address", id: key, address });
    await o.claim(ann); await save(o, ann); await o.claim(bob, "Other");
    expect(await o.see(`/admin/page/${key}`)).toContain("One more battle, then we port.");
    for (const bad of ["other", "a b", "<x>", ""]) { await move(bad); expect((await o.open("/emerald/testmate")).status, bad).toBe(200); }
    await move("The-Kraken2");
    expect((await o.open("/emerald/testmate")).status).toBe(404); // the old one doesn't lead to the new one
    const html = await (await o.open("/emerald/the-kraken2")).text();
    expect(html).toContain("<h1>Testmate</h1>");
    expect(html).toContain("/contact?page=emerald/the-kraken2");
    expect((await save(o, ann)).data.page).toMatchObject({ key, address: "emerald/the-kraken2" }); // the app goes on saving it
    await o.act({ action: "page-address", id: "emerald/other", address: "testmate" });
    expect((await o.open("/emerald/the-kraken2")).status).toBe(200);
    await move("newmate");
    expect((await o.claim(bob, "Newmate")).status).toBe(409); // a pirate whose name is somebody's address
    await o.act({ action: "page-delete", id: key });
    expect((await o.claim(bob, "Newmate")).data.page).toMatchObject({ address: "emerald/newmate" });
  });
  it("deletes it with everything kept about it, after asking", async () => {
    const o = setup();
    await o.claim(ann); await save(o, ann); await o.claim(bob); await o.api(bob, "POST", "/phrase", mate);
    await o.act({ action: "page-delete", id: "emerald/testmate", sure: "0" });
    expect((await o.api(ann, "GET", "")).data.pages).toHaveLength(1);
    await o.act({ action: "page-delete", id: "emerald/testmate" });
    for (const t of ["pirate_pages", "pirate_page_claims", "pirate_page_phrases"]) expect(o.raw.prepare(`SELECT * FROM ${t}`).all(), t).toEqual([]);
    expect((await save(o, ann)).status).toBe(403); // the app can't bring it back by itself
    expect(await o.see("/admin/page/emerald/testmate")).toContain("doesn't exist");
  });
  it("takes a pirate's name off everybody's page, and it stays off", async () => {
    const o = setup(), with2 = { look: look({ on: ["month", "mates"] }), content: content({ mates: [{ pirate: "Goodmate", n: 4 }, { pirate: "Shymate", n: 2 }] }) };
    const names = () => (JSON.parse((o.raw.prepare("SELECT content FROM pirate_pages").get() as any).content) as Content).mates!.map((m) => m.pirate);
    await o.claim(ann); await save(o, ann, with2);
    await o.act({ action: "page-unname", id: "shymate", ocean: "Meridian" });
    expect(names()).toEqual(["Goodmate", "Shymate"]);
    await o.act({ action: "page-unname", id: "shymate", ocean: "Emerald" });
    expect(names()).toEqual(["Goodmate"]);
    await save(o, ann, with2);
    expect(names()).toEqual(["Goodmate"]);
    await o.act({ action: "page-name", id: "emerald/shymate" });
    await save(o, ann, with2);
    expect(names()).toEqual(["Goodmate", "Shymate"]);
  });
  it("finds pages by pirate, address or Discord", async () => {
    const o = setup();
    await o.claim(ann); await o.claim(bob, "Other");
    const found = async (q: string) => [...(await o.see(`/admin?find=${encodeURIComponent(q)}`)).matchAll(/href="\/admin\/page\/([^"]+)"/g)].map((m) => m[1]);
    expect(await found("")).toHaveLength(2);
    expect(await found("testm")).toEqual(["emerald/testmate"]);
    expect(await found("bob")).toEqual(["emerald/other"]);
    expect(await found("%")).toEqual([]);
  });
});

describe("what can be on a page", () => {
  it("no links, and nothing gets through as code", async () => {
    for (const bad of ["see www.x.com", "https://a", "join discord.gg/x", "a://b"]) expect(ownWords(bad), bad).toBeNull();
    for (const ok of ["One more battle, then we port.", "Rum... and more rum!", "Mr. Barnacle"]) expect(ownWords(ok)).toBe(ok);
    const o = setup(), x = `"><script>alert(1)</script>`;
    await o.claim(ann);
    expect((await save(o, ann, { look: look({ motto: "www.x.com" }) })).status).toBe(400);
    const all = look({ motto: x, on: [...DEFAULT_LOOK.order], picture: x, colour: x as never });
    await save(o, ann, { look: all, content: content({ latest: [{ at: Date.now(), route: x, from: x, to: x, ship: x, won: 1, battles: 1, poe: 1, kb: 1, edited: x as never }], mates: [{ pirate: x, n: 1 }, { pirate: "Goodmate", n: 2 }], fav: { ship: { name: x, n: 1, of: 1 }, route: { name: x, n: 1 } }, groups: { ship: [{ name: x, perHour: 1, won: 1, battles: 1, pillages: 1 }], day: [] }, shoppes: [{ name: x, trade: x, island: x, role: "owner", about: x }] }) });
    for (const tab of ["", "?tab=shoppes", "?tab=%22%3E%3Cscript%3E"]) {
      const html = await (await o.open(`/emerald/testmate${tab}`)).text();
      expect(html).not.toMatch(/<script/i);
    }
    expect(await (await o.open("/emerald/testmate")).text()).toContain("Goodmate");
  });
  it("only the sections that are on are kept, and only what a page knows", () => {
    const c = cleanContent({ ...content(), mates: [{ pirate: "Goodmate", n: 1 }], shoppes: [{ name: "Forge", trade: "Iron monger", island: null, role: "owner", about: "", coffers: 5000, orders: [1] }], secret: 1 }, ["month", "shoppes"])!;
    expect(Object.keys(c).sort()).toEqual(["month", "pc", "runs", "shoppes"]);
    expect(c.shoppes![0]).toEqual({ name: "Forge", trade: "Iron monger", island: null, role: "owner", about: "" });
    expect(cleanLook({ order: ["mates", "mates", "x"], on: ["x", "month"] })).toMatchObject({ order: ["mates", ...DEFAULT_LOOK.order.filter((s) => s !== "mates" && s !== "duty" && s !== "badges")], on: ["month"], picture: "cheer" });
    expect(cleanContent({ month: { perHour: Infinity, won: -5, battles: "7" } }, ["month"])!.month).toEqual({ perHour: null, won: 0, battles: 0, kb: 0, pillages: 0 });
  });
  it("a shoppe shows what it sells and that it's hiring, and nothing else", () => {
    const shoppe = (more: object) => cleanContent({ ...content(), shoppes: [{ name: "Forge", trade: "Iron monger", island: null, role: "owner", about: "", ...more }] }, ["shoppes"]);
    const goods = ["A", "B", "C", "D", "E", "F"].map((item) => ({ item, price: 10, have: 400 }));
    expect(shoppe({ sells: goods, hiring: "yes", pricedAt: 5 })!.shoppes![0]).toEqual({ name: "Forge", trade: "Iron monger", island: null, role: "owner", about: "", pricedAt: 5, sells: goods.slice(0, 5).map(({ item, price }) => ({ item, price })) });
    expect(shoppe({ sells: [{ item: "Rum", price: null }], hiring: true, pricedAt: 5 })!.shoppes![0]).toMatchObject({ hiring: true, sells: [{ item: "Rum", price: null }] });
    expect(shoppe({ sells: [{ item: "www.x.com", price: 1 }] })).toBeNull();
  });
  it("a new PC with little history adds to the page instead of emptying it", () => {
    const t = Date.now(), run = (at: number, poe: number) => ({ at, route: null, from: null, to: null, ship: null, won: 1, battles: 1, poe, kb: null, edited: null });
    const old = content({ latest: [run(t - DAY, 5)], proud: { haul: { value: 900, at: 1, ship: null }, kb: null, hour: null } });
    const little = content({ pc: "pc2", runs: 1, month: { perHour: 1, won: 1, battles: 1, kb: 0, pillages: 1 }, latest: [run(t, 7)], proud: { haul: { value: 1000, at: 2, ship: null }, kb: null, hour: null } });
    expect(joinContent(old, little)).toMatchObject({ pc: "pc1", runs: 40, month: { pillages: 10 }, proud: { haul: { value: 1000 } }, latest: [{ poe: 7 }, { poe: 5 }] });
    expect(joinContent(old, { ...little, pc: "pc1" })).toMatchObject({ month: { pillages: 1 } }); // the same PC: the player deleted runs
    expect(joinContent(old, { ...little, runs: 50 })).toMatchObject({ pc: "pc2", month: { pillages: 1 } });
  });
  it("every picture is there", () => {
    const files = readdirSync(new URL("../help-site/img/pirate/", import.meta.url));
    for (const g of Object.values(PICTURES)) for (const id of Object.keys(g)) expect(files).toContain(pictureFile(id));
  });
});

it("pages nobody touched for two years go, with their claims", async () => {
  const o = setup();
  await o.claim(ann); await o.claim(bob); await o.claim(ann, "Second");
  o.raw.prepare("UPDATE pirate_pages SET updated_at = ? WHERE key = 'emerald/testmate'").run(now() - 800 * 86_400);
  await cleanup(o.db, now());
  expect(o.raw.prepare("SELECT key FROM pirate_pages").all()).toEqual([{ key: "emerald/second" }]);
  expect(o.raw.prepare("SELECT * FROM pirate_page_claims").all()).toEqual([]);
});

describe("on duty", () => {
  const duty = (more: object = {}) => ({ pc: "pc1", reports: 600, since: Date.UTC(2026, 10, 9, 12), stations: [{ id: "gunnery", n: 400, usual: 4, best: 5, bestN: 77, strong: 390 }, { id: "sail", n: 50, usual: 4, best: 5, bestN: 5, strong: 40, tokens: [10, 20, 30, 40] }], cannons: 12_345, weeks: [{ at: Date.UTC(2026, 11, 21, 12), n: 1750 }], haul: [30, 20, 10], isle: [100, 50, 5], other: 12, ...more });
  const on = (more: Partial<Look> = {}) => look({ on: ["month", "duty"], ...more });
  it("has its own tab, and its best numbers on the first one", async () => {
    const o = setup();
    await o.claim(ann);
    expect((await save(o, ann, { look: on(), content: content({ duty: duty() as never }) })).status).toBe(200);
    const front = await (await o.open("/emerald/testmate")).text(), tab = await (await o.open("/emerald/testmate?tab=duty")).text();
    for (const has of ["On duty", "12,345", "maneuver tokens", "227", "best station"]) expect(front).toContain(has);
    expect(front).not.toContain("wolf boxes");
    for (const has of ["Excellent", "77 Incredible", "flotsam", "antediluvian chests", "wolf boxes", "1,750", "since 9 Nov"]) expect(tab).toContain(has);
    expect(tab).not.toMatch(/ style=/); // the page's policy would drop it
  });
  it("keeps only what it knows, as plain numbers", () => {
    const c = cleanContent(content({ duty: duty({ secret: "x", cannons: "<b>9</b>", haul: ["<i>"], stations: [{ id: "gunnery", n: 5, usual: 99, best: -1 }, { id: "gunnery", n: 6 }, { id: "<script>", n: 5 }] }) as never }), ["duty"])!;
    expect(c.duty).toEqual({ pc: "pc1", reports: 600, since: Date.UTC(2026, 10, 9, 12), stations: [{ id: "gunnery", n: 5, usual: 5, best: 0, bestN: 0, strong: 0 }], isle: [100, 50, 5], other: 12 });
    expect(cleanContent(content({ duty: duty() as never }), ["month"])!.duty).toBeUndefined();
  });
  it("a PC with fewer reports doesn't replace them, and a station left out later goes from the page", async () => {
    const o = setup();
    await o.claim(ann);
    await save(o, ann, { look: on(), content: content({ duty: duty() as never }) });
    const less = duty({ pc: "pc2", reports: 3, cannons: 7, stations: [] });
    const kept = await save(o, ann, { look: on({ hide: ["gunnery"] }), content: content({ pc: "pc2", runs: 90, duty: less as never }) });
    expect(kept.data.page.content.duty).toMatchObject({ pc: "pc1", reports: 600 });
    expect(kept.data.page.content.duty.cannons).toBeUndefined();
    expect(kept.data.page.content.duty.stations.map((s: any) => s.id)).toEqual(["sail"]);
  });
  it("isn't listed for a Barnacle from before it, which has no name for it", () => {
    expect(cleanLook({ order: ["month"], on: ["month"] })!.order).not.toContain("duty");
    expect(cleanLook({ order: ["month"], on: ["duty"] })!.order).toContain("duty");
    expect(cleanLook({ order: [], on: [], hide: ["rigging", "<b>"] })!.hide).toEqual(["rigging"]);
  });
  it("the kraken's loot is on the first tab too, with the player's own part on the monsters' tab", async () => {
    const o = setup();
    await o.claim(ann);
    await save(o, ann, { look: look({ on: ["month", "monsters"] }), content: content({ monsters: { atlantis: null, kraken: { runs: 3, entries: 9, eggs: 4, pods: 20, ink: 311, mine: { eggs: 2, pods: 5, ink: 88 }, most: { ink: 150, at: Date.UTC(2026, 11, 25, 12) } } } }) });
    const front = await (await o.open("/emerald/testmate")).text(), tab = await (await o.open("/emerald/testmate?tab=monsters")).text();
    for (const has of ["Kraken Hunt", "311", "most ink in a run, 25 Dec"]) expect(front).toContain(has);
    for (const has of ["ink I brought", "88"]) expect(tab).toContain(has);
  });
});

describe("badges", () => {
  const on = (more: object = {}) => ({ look: look({ on: ["badges", "month", "monsters"], ...more }), content: content({ badges: [{ id: "ink", n: 114 }, { id: "helm", n: 12 }], monsters: { atlantis: { runs: 5, citadels: 1, chests: 9 }, kraken: null } }) });
  const kept = (o: ReturnType<typeof setup>) => (JSON.parse((o.raw.prepare("SELECT content FROM pirate_pages").get() as any).content) as Content).badges;
  it("only known, earned ones are kept, and First Barnacles can't be asked for", () => {
    const c = cleanContent({ ...content(), badges: [{ id: "ink", n: 114 }, { id: "ink", n: 9e9 }, { id: "helm", n: 9 }, { id: "first", n: 1 }, { id: "<x>", n: 99 }, { id: "dry", n: "50" }] }, ["badges"])!;
    expect(c.badges!.map((b) => b.id)).toEqual(["ink"]);
    expect(cleanContent({ ...content(), badges: [{ id: "ink", n: 114 }] }, ["month"])!.badges).toBeUndefined();
  });
  it("show on the first tab, and the sea monster ones on theirs too", async () => {
    const o = setup();
    await o.claim(ann); await save(o, ann, on());
    const html = await (await o.open("/emerald/testmate")).text(), sea = await (await o.open("/emerald/testmate?tab=monsters")).text();
    for (const has of ["badge-ink-2.svg", "badge-helm-1.svg", "badge-first-1.svg", "114 ink in one kraken run", 'href="/badges"']) expect(html).toContain(has);
    expect(sea).toContain("badge-ink-2.svg");
    expect(sea).not.toContain("badge-helm");
    expect(html).toContain("img/social-card.png");
  });
  it("a link to one shows its name and picture, only if it's on the page", async () => {
    const o = setup(), see = async (id: string) => (await o.open(`/emerald/testmate?badge=${encodeURIComponent(id)}`)).text();
    await o.claim(ann); await save(o, ann, on({ hideBadges: ["helm"] }));
    const html = await see("ink");
    expect(html).toContain('og:title" content="Testmate earned Inky Fingers, silver"');
    expect(html).toContain("https://barnacle.here/img/badge/ink-2.png");
    expect(html).toContain('class="t lit"');
    for (const id of ["helm", "dry", '"><script>', "constructor"]) { const h = await see(id); expect(h, id).not.toContain("earned"); expect(h).not.toMatch(/<script/i); }
    expect(kept(o)!.map((b) => b.id)).toEqual(["ink"]); // what's left out isn't kept either
  });
  it("First Barnacles is for pages made before 2.0 came out", async () => {
    const o = setup(), has = async () => (await (await o.open("/emerald/testmate")).text()).includes("badge-first");
    await o.claim(ann); await save(o, ann, on());
    expect((await o.api(ann, "GET", "")).data.pages[0].first).toBe(true);
    o.raw.prepare("INSERT INTO meta (key, value) VALUES ('remind_go', ?)").run(now() + 100);
    expect(await has()).toBe(true);
    o.raw.prepare("UPDATE meta SET value = ? WHERE key = 'remind_go'").run(now() - 100);
    expect(await has()).toBe(false);
    expect((await o.api(ann, "GET", "")).data.pages[0].first).toBe(false);
  });
  it("one earned on another PC stays, also when an older Barnacle saves the page", async () => {
    const o = setup();
    await o.claim(ann); await save(o, ann, on());
    await save(o, ann, { ...on(), content: content({ pc: "pc2", runs: 90, badges: [{ id: "helm", n: 60 }] }) });
    expect(kept(o)).toEqual([{ id: "ink", n: 114 }, { id: "helm", n: 60 }]);
    await save(o, ann, { ...on(), content: content({ pc: "pc2", runs: 91 }) });
    expect(kept(o)).toHaveLength(2);
    await save(o, ann);
    expect(kept(o)).toHaveLength(2); // the default look has badges on
    await save(o, ann, { look: look({ on: ["month"] }) });
    expect(kept(o)).toBeUndefined();
  });
});
