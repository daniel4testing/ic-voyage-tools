// 1.8: the Bugle's ocean edition: made on the admin page, a draft until it's published, and only with what players put on
// their own pages. Every pirate and shoppe here is made up.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { finished } from "../src/bugle-blockades";
import { pressEdition, withSections, type OpenPage, type SectionId } from "../src/bugle-edition";
import { issuePage } from "../src/bugle-view";
import type { Db, DbStatement } from "../src/db";
import worker from "../src/index";
import { DEFAULT_LOOK, type Content, type Look } from "../src/page-view";
import { signSession } from "../src/session";

const SECRET = "session-secret", ADMIN = "100000000000000009", now = () => Math.floor(Date.now() / 1000);
const list = readFileSync(new URL("../../app/test/fixtures/blockades-emerald-2026-12-20-pukru-live.json", import.meta.url), "utf8");
const look = (...on: Look["on"]): Look => ({ ...DEFAULT_LOOK, on });
const content = (more: Partial<Content>): Content => ({ pc: "pc", runs: 3, ...more });
const latest = [{ at: Date.now() - 86_400_000, route: null, from: null, to: null, ship: "Soggy Biscuit", won: 7, battles: 8, poe: 12_345, kb: null, edited: null }];
const shoppes: Content["shoppes"] = [{ name: "Pretend Planks", trade: "Shipyard", island: "Admiral Island", role: "owner", about: "come on in", hiring: true }, { name: "Quiet Quills", trade: "Tailor", island: null, role: "owner", about: "" }];

function setup() {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values),
    first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }),
    run: async () => ({ meta: { changes: raw.prepare(sql).run(...params).changes } }),
  });
  const db: Db = { prepare: (sql) => statement(sql), batch: async (all) => { for (const s of all) await s.run(); } };
  const env = { DB: db, SESSION_SECRET: SECRET, ADMIN_DISCORD_ID: ADMIN, ASSETS: { fetch: async () => new Response("nope", { status: 404 }) } };
  const page = (pirate: string, l: Look, c: Content, more: { on?: number; ocean?: string; down?: number } = {}) => raw.prepare("INSERT INTO pirate_pages (key, address, ocean, pirate, owner, owner_name, is_on, taken_down, look, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'Secretdiscord', ?, ?, ?, ?, 1, ?)")
    .run(`${more.ocean ?? "Emerald"}/${pirate}`.toLowerCase(), `${more.ocean ?? "Emerald"}/${pirate}`.toLowerCase(), more.ocean ?? "Emerald", pirate, `1000000000000000${pirate.length + 10}`, more.on ?? 1, more.down ?? 0, JSON.stringify(l), JSON.stringify(c), now());
  const cookie = async (uid: string) => `ivt_session=${await signSession({ uid, name: "Admin", exp: now() + 3600, checked: now(), kind: "admin" }, SECRET)}`;
  const admin = async (form?: Record<string, string> | [string, string][], uid = ADMIN) => {
    const headers = { Cookie: await cookie(uid) };
    const text = await (await worker.fetch(new Request("https://lists.barnacle.here/admin", { headers }), env as never)).text();
    if (!form) return text;
    const t = /name="t" value="([^"]+)"/.exec(text)?.[1] ?? "";
    const res = await worker.fetch(new Request("https://lists.barnacle.here/admin/do", { method: "POST", headers, body: new URLSearchParams([["t", t], ...(Array.isArray(form) ? form : Object.entries(form))]) }), env as never);
    return res.text();
  };
  const open = async (path: string, form?: Record<string, string>) => { const res = await worker.fetch(new Request(`https://barnacle.here${path}`, form ? { method: "POST", body: new URLSearchParams(form) } : {}), env as never); return { status: res.status, text: await res.text() }; };
  return { raw, admin, open, page };
}
beforeEach(() => { vi.stubGlobal("fetch", async () => new Response(list)); });
afterEach(() => vi.unstubAllGlobals());

describe("the admin's ocean edition", () => {
  it("is a draft with its own link until it's published, and then anybody can read it", async () => {
    const o = setup();
    o.page("Pretendpolly", look("latest", "shoppes"), content({ latest, shoppes }));
    await o.admin({ action: "bugle-edition", ocean: "Emerald", head: "Barney for mayor", note: "Hello <b>ocean</b>" });
    const row = () => o.raw.prepare("SELECT * FROM bugles").get() as { code: string; issue: string; owner: string };
    const draft = JSON.parse(row().issue).edition.draft as string, at = `/bugle/${row().code}`;
    expect(row().owner).toBe(ADMIN);
    expect((await o.open(at)).status).toBe(404); expect((await o.open(`${at}?draft=no`)).status).toBe(404); expect((await o.open(`${at}/names?draft=${draft}`)).status).toBe(404);
    const seen = await o.open(`${at}?draft=${draft}`);
    expect(seen.status).toBe(200); expect(seen.text).toContain("Barney for mayor"); expect(seen.text).toContain("Hello &lt;b&gt;ocean&lt;/b&gt;");
    expect(seen.text).toContain("Pretendpolly"); expect(seen.text).toContain("Pretend Planks"); expect(seen.text).toContain("Get Barnacle free");
    expect(seen.text).not.toContain("Quiet Quills"); expect(seen.text).not.toContain("Secretdiscord"); expect(seen.text).not.toContain(ADMIN);
    await o.admin({ action: "bugle-again", id: row().code });
    expect((await o.open(`${at}?draft=${draft}`)).status).toBe(404); expect(JSON.parse(row().issue).head).toBe("Barney for mayor");
    expect(await o.admin()).not.toContain("/global Extra");
    await o.admin({ action: "bugle-publish", id: row().code });
    expect((await o.open(at)).status).toBe(200);
    expect(await o.admin()).toContain(`/global Extra, extra! Barney for mayor. The Barnacle Bugle is out: https://barnacle.here${at}`);
    await o.open(`${at}/names`, { name: "pretendpolly" });
    const after = (await o.open(at)).text;
    expect(after).not.toContain("Pretendpolly"); expect(after).not.toContain("Pretend Planks");
  });
  it("leaves out what the admin unticks, also in a paper that's already out, and can bring it back", async () => {
    const o = setup(), row = () => o.raw.prepare("SELECT * FROM bugles").get() as { code: string; issue: string };
    o.page("Pretendpolly", look("latest", "shoppes"), content({ latest, shoppes }));
    const only = (...show: string[]): [string, string][] => [["sections", "1"], ...show.map((s): [string, string] => ["show", s])];
    await o.admin([["action", "bugle-edition"], ["ocean", "Emerald"], ["note", "Ahoy"], ...only("story", "blockades", "world", "jobs", "ads", "notices")]);
    const draft = JSON.parse(row().issue).edition.draft as string, at = `/bugle/${row().code}`;
    const first = (await o.open(`${at}?draft=${draft}`)).text;
    expect(first).not.toContain("Captains in the news"); expect(first).toContain("Help wanted"); expect(JSON.parse(row().issue).head).not.toContain("[[");
    expect(await o.admin()).toMatch(/value="captains">/); // the next one starts with the same choice
    await o.admin({ action: "bugle-publish", id: row().code });
    await o.admin([["action", "bugle-sections"], ["id", row().code], ...only("captains")]);
    const second = (await o.open(at)).text;
    expect(second).toContain("Captains in the news"); expect(second).toContain("From the editor"); expect(second).toContain("Get Barnacle free");
    expect(second).not.toMatch(/Help wanted|News from everywhere|Paid for with coffee|Notices from the galley|blockades/);
    await o.admin([["action", "bugle-sections"], ["id", row().code], ...only("story", "world")]);
    expect((await o.open(at)).text).not.toMatch(/Pretendpolly|Pretend Planks/);
  });
  it("changes a headline about a section that's gone, but never the admin's own", () => {
    const pages: OpenPage[] = [{ pirate: "Pretendpolly", address: "emerald/pretendpolly", look: look("latest"), content: content({ latest }) }], seen = new Set<string>();
    const make = (seed: number, skip: SectionId[] = [], head = "") => pressEdition({ ocean: "Emerald", day: "2026-12-21", now: Date.now(), head, note: "", news: { results: seed % 2 ? finished(list)! : [], seen: true }, pages, skip }, seed).issue;
    for (let seed = 1; seed < 400; seed++) {
      const o = make(seed), about = o.edition!.about;
      expect(make(seed, ["captains", "blockades", "market"]).edition!.about).toBeUndefined();
      if (!about) { expect(withSections(o, ["captains", "blockades"], seed).head).toBe(o.head); continue; }
      seen.add(about);
      const cut = withSections(o, [about], seed);
      expect(cut.head).not.toBe(o.head); expect(cut.head).not.toMatch(/\[\[|\{/); expect(cut.edition!.about).toBeUndefined(); expect(withSections(o, ["ads"], seed).head).toBe(o.head);
    }
    expect([...seen].sort()).toEqual(["blockades", "captains"]);
    const own = make(1, [], "Mine"); own.edition!.ownHead = true; expect(withSections(own, ["blockades"], 1).head).toBe("Mine");
  });
  it("is only for the admin", async () => {
    const o = setup();
    await o.admin({ action: "bugle-edition", ocean: "Emerald" }, "100000000000000002");
    expect(o.raw.prepare("SELECT COUNT(*) AS n FROM bugles").get()).toEqual({ n: 0 });
  });
  it("leaves out pages that are off, taken down, on another ocean, or whose pirate doesn't want to be named", async () => {
    const o = setup(), c = content({ latest, shoppes });
    o.page("Offolly", look("latest", "shoppes"), c, { on: 0 }); o.page("Downdaisy", look("latest", "shoppes"), c, { down: 1 }); o.page("Farawayfred", look("latest", "shoppes"), c, { ocean: "Meridian" });
    o.page("Shysheila", look("latest", "shoppes"), c); o.raw.prepare("INSERT INTO pirate_page_unnamed VALUES ('emerald/shysheila', 1)").run();
    o.page("Hiddenharry", look("fav"), c); // his numbers and shoppes aren't among the parts he shows
    await o.admin({ action: "bugle-edition", ocean: "Emerald" });
    const issue = (o.raw.prepare("SELECT issue FROM bugles").get() as { issue: string }).issue;
    expect(issue).not.toMatch(/Offolly|Downdaisy|Farawayfred|Shysheila|Hiddenharry|Pretend Planks/);
  });
  it("is complete on every ocean, with and without news and pages", () => {
    const pages: OpenPage[] = [
      { pirate: "Pretendpolly", address: "emerald/pretendpolly", look: look("latest", "shoppes"), content: content({ latest, shoppes, mates: [{ pirate: "Matemartha", n: 9 }] }) },
      { pirate: "Bogusbea", address: "emerald/bogusbea", look: look("proud", "monsters", "month", "mates"), content: content({ mates: [{ pirate: "Matemartha", n: 9 }], proud: { haul: { value: 40_123, at: 1, ship: null }, kb: null, hour: null }, month: { perHour: null, won: 31, battles: 40, kb: 0, pillages: 4 }, monsters: { atlantis: { runs: 2, citadels: 3, chests: 40 }, kraken: null } }) }];
    const heads = new Set<string>();
    for (let seed = 1; seed < 1500; seed++) {
      const { issue } = pressEdition({ ocean: ["Emerald", "Obsidian"][seed % 2], day: "2026-12-21", now: Date.now(), head: "", note: "", news: { results: seed % 3 ? finished(list)! : [], seen: true }, pages: seed % 5 ? pages : [] }, seed);
      const html = issuePage(issue, "abc234", new Set(), null);
      heads.add(issue.head);
      expect(html).not.toMatch(/\{\w+\}|\[\[|undefined|NaN|Matemartha|<p><\/p>/);
      expect(issue.head).toBeTruthy(); expect(issue.edition!.ads).toHaveLength(3); expect(new Set(issue.edition!.ads.map(([h]) => h)).size).toBe(3);
      expect(!!issue.blockades).toBe(seed % 3 !== 0);
    }
    expect(heads.size).toBeGreaterThan(20);
  });
});
