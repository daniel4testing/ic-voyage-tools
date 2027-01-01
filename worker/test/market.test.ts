// barnacle.here/market: what moved, and one good on every island. Every shoppe and price here is made up.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { Db, DbStatement } from "../src/db";
import { movesOf, near, slugOf } from "../src/market";
import { handleMarket } from "../src/market-view";
import { MAPS } from "../src/market-maps";

function setup() {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values), first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }), run: async () => ({ meta: { changes: raw.prepare(sql).run(...params).changes } }),
  });
  const db = { prepare: (sql) => statement(sql), batch: async (all) => { for (const s of all) await s.run(); } } as Db;
  const day = (d: string, goods: object, ocean = "Emerald") => raw.prepare("INSERT INTO market_days (ocean, day, goods) VALUES (?, ?, ?)").run(ocean, d, JSON.stringify(goods));
  const isles = (d: string, goods: object, ocean = "Emerald") => raw.prepare("INSERT INTO market_isles VALUES (?, ?, ?)").run(ocean, d, JSON.stringify({ isles: ["Admiral Island", "Isle of Kent", "Nowhere Rock"], goods }));
  const get = async (path: string) => { const r = (await handleMarket(new Request(`https://barnacle.here${path}`), db))!; return { status: r.status, to: r.headers.get("Location"), text: await r.text(), r }; };
  return { raw, db, day, isles, get };
}
const A = { Wood: [19, 90], "Kraken's blood": [14000, 50], "Lime cloth": [100, 40], Limes: [5, 40], Grog: [37, 90], "Ice blue paint": [0, 0], "Plum paint": [100, 3] };
const B = { Wood: [22, 90], "Kraken's blood": [14000, 50], "Lime cloth": [80, 40], Limes: [50, 40], Grog: [38, 90], "Ice blue paint": [0, 0], "Plum paint": [200, 3] };
function filled() {
  const s = setup();
  s.day("2026-12-25", A); s.day("2027-01-01", B); s.day("2027-01-02", { ...B, Wood: [21, 90] });
  s.isles("2026-12-25", { Wood: [[0, 20, 1, 25], [0, 24]] });
  s.isles("2027-01-02", { Wood: [[0, 21, 1, 19, 2, 30], [0, 27, 1, 26]], "Kraken's blood": [[1, 14000], []] });
  return s;
}

describe("the market's numbers", () => {
  it("finds what moved, without fruit, single PoE steps or things few shoppes sell", () => {
    const { moves, others } = movesOf("Emerald", [{ goods: A }, { goods: B }] as never);
    expect(moves.map((m) => [m.item, m.up, m.pct])).toEqual([["Lime cloth", false, 20], ["Wood", true, 16]]);
    expect(others).toBe(3);
  });
  it("picks the day nearest to a week off, and makes addresses", () => {
    expect(near(["2026-12-20", "2026-12-25", "2027-01-01"], "2027-01-02", -7)).toBe("2026-12-25");
    expect(near(["2027-01-02"], "2027-01-02", -7)).toBeNull();
    expect(slugOf("Old man's beard")).toBe("old-mans-beard");
  });
  it("has every island once, inside its ocean's frame", () => {
    for (const { box: [x, y, w, h], isles } of Object.values(MAPS)) for (const [a, b] of Object.values(isles)) { expect(a > x && a < x + w).toBe(true); expect(b > y && b < y + h).toBe(true); }
    expect(Object.values(MAPS).map((m) => Object.keys(m.isles).length)).toEqual([113, 92, 109, 35]);
  });
});

describe("the market pages", () => {
  it("shows a week on an ocean, and goes back in time", async () => {
    const { get } = filled(), { text, r } = await get("/market");
    expect(text).toContain("December 25 to January 2"); expect(text).toContain('href="/market/emerald/lime-cloth"'); expect(text).toContain("100 to 80 PoE");
    expect(text).not.toMatch(/style=/); expect(r.headers.get("Content-Security-Policy")).toContain("connect-src 'self'");
    expect((await get("/market/emerald?at=2027-01-01")).text).toContain("December 25 to January 1");
    expect((await get("/market?at=2026-12-25")).text).toContain("This is the first day we have");
    expect((await get("/market/meridian")).text).toContain("The first prices come tomorrow");
    for (const other of ["/league", "/market/nowhere", "/market/market.css", "/markets"]) expect(await handleMarket(new Request(`https://barnacle.here${other}`), setup().db)).toBeNull();
  });
  it("shows a good on every island, with what changed in a week", async () => {
    const { get } = filled(), { text } = await get("/market/emerald/wood");
    expect(text).toContain("Shoppes sell it from <b>19 PoE</b> at Kent, and pay up to <b>27 PoE</b> at Admiral.");
    expect(text).toContain("Its usual price went from 19 to 21 since December 25.");
    expect(text).toMatch(/Kent<\/td><td class="c"><span aria-hidden="true">▼<\/span><span class="sr">down<\/span> 24%/); expect(text).toContain("Nowhere Rock</td>");
    const old = (await get("/market/emerald/wood?at=2027-01-01")).text;
    expect(old).toContain("We kept only the whole ocean's price that day"); expect(old).toContain('href="/market/emerald/wood?at=2026-12-25"');
    expect((await get("/market/emerald/wood?at=2026-12-25&side=sell")).text).toContain("On December 25, shoppes sold it from <b>20 PoE</b> at Admiral");
    expect((await get("/market/emerald/krakens-blood")).text).toContain("and nobody is buying.");
  });
  it("finds a good by its name, and says so when there's none", async () => {
    const { get } = filled();
    expect(await get("/market/emerald?good=WOOD")).toMatchObject({ status: 302, to: "/market/emerald/wood" });
    expect((await get("/market/emerald?good=lime")).text).toContain('<li><a href="/market/emerald/limes">Limes</a></li>');
    const none = (await get("/market/emerald?good=%3Cb%3Esword")).text;
    expect(none).toContain("Nothing called &quot;&lt;b&gt;sword&quot;".replace(/&quot;(?=&lt;)|&quot;$/g, '"')); expect(none).not.toContain("<b>sword");
    expect((await get("/market/emerald/sword")).status).toBe(404);
    expect((await get("/market/emerald/ice-blue-paint")).text).toContain("Nobody has sold any since we started looking.");
  });
  it("stays polite when the tables aren't there", async () => {
    const { raw, get } = setup(); raw.exec("DROP TABLE market_days"); vi.spyOn(console, "warn").mockImplementation(() => {});
    expect((await get("/market")).status).toBe(503);
  });
});
