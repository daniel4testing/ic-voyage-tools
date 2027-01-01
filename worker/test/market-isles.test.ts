// What each good costs on each island, kept once a day. Every shoppe here is made up.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { marketLook } from "../src/bugle-market";
import type { Db, DbStatement } from "../src/db";
import { islePrices } from "../src/market-isles";

const HEAD = "island,commodity,store,buy_price,buy_quantity,sell_price,sell_quantity";
const list = [HEAD, `Bogus Island,Wood,"Madeup Goods, Shed 1",18,100,22,5`, "Bogus Island,Wood,Shed Two,20,0,21,40", "Bogus Island,Wood,Shed Three,19,1,1,0", "Pretend Island,Wood,Shed Four,25,7,0,0", "Pretend Island,Stone,Shed Five,0,0,2,9", "Nowhere,Stone,Shed Six,0,0,0,0", "broken line"].join("\r\n");
/** Long enough to be taken for the real list. */
const long = `${HEAD}\n${Array.from({ length: 30 }, (_, i) => Array.from({ length: 6 }, (_, n) => `Bogus Island,Good ${String.fromCharCode(65 + i % 26)}${i > 25 ? "x" : ""},Shed ${n},3,10,${20 + n},500`).join("\n")).join("\n")}`;
function setup(without = "") {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) if (f !== without) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values), first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }), run: async () => ({ meta: { changes: raw.prepare(sql).run(...params).changes } }),
  });
  return { raw, db: { prepare: (sql) => statement(sql), batch: async (all) => { for (const s of all) await s.run(); } } as Db };
}
const NOW = Date.parse("2027-01-02T10:15:00Z") / 1000; // Emerald's turn
afterEach(() => vi.unstubAllGlobals());

describe("the islands' prices", () => {
  it("keeps the lowest selling and the highest buying price of each island, only with goods or an order behind it, and no shoppe", () => {
    const got = islePrices(list);
    expect(got).toEqual({ isles: ["Bogus Island", "Pretend Island"], goods: { Wood: [[0, 21], [0, 19, 1, 25]], Stone: [[1, 2], []] } });
    expect(JSON.stringify(got)).not.toMatch(/Shed|Madeup/);
    expect(islePrices("").isles).toEqual([]);
  });
  it("is saved with the daily look, which asks the game only once, and old days go", async () => {
    const { db, raw } = setup(); let asked = 0;
    vi.stubGlobal("fetch", async () => { asked++; return new Response(long); });
    raw.prepare("INSERT INTO market_isles VALUES ('Emerald', '2025-01-01', '{}')").run();
    await marketLook(db, NOW); expect(asked).toBe(1);
    const rows = raw.prepare("SELECT ocean, day, prices FROM market_isles").all() as { ocean: string; day: string; prices: string }[];
    expect(rows.map((r) => [r.ocean, r.day])).toEqual([["Emerald", "2027-01-02"]]);
    expect(JSON.parse(rows[0].prices).goods["Good A"]).toEqual([[0, 20], [0, 3]]);
  });
  it("leaves the ocean's prices alone when its table isn't there yet", async () => {
    const { db, raw } = setup("0024_market_isles.sql"); vi.stubGlobal("fetch", async () => new Response(long)); vi.spyOn(console, "warn").mockImplementation(() => {});
    await marketLook(db, NOW);
    expect((raw.prepare("SELECT goods FROM market_days").get() as { goods: string }).goods).toContain("Good A");
  });
});
