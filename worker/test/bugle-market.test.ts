// 1.8: the market column in the Bugle's ocean edition. Every shoppe here is made up.
import Database from "better-sqlite3";
import { readFileSync, readdirSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pressEdition } from "../src/bugle-edition";
import { isRandom, marketDay, marketDays, marketLook, marketNote, whereOf, type MarketDay } from "../src/bugle-market";
import { issuePage } from "../src/bugle-view";
import type { Db, DbStatement } from "../src/db";

const GOODS = ["Limes", "Iron", "Wood", "Swill", "Grog", "Kraken's blood", "Black dye", "Hemp", "Stone", "Madder", "Indigo", "Weld", "Cowslip", "Nettle", "Yarrow", "Varnish", "Lacquer", "Lifeboats", "Bananas", "Mangos", "Rubies", "Small cannon balls"];
const base = (i: number) => (GOODS[i] === "Kraken's blood" ? 14_000 : 20 + i * 10);
/** Twenty shoppes on two islands sell each thing. `at`: another price for some things. */
function csv(at: Record<string, number> = {}, none: string[] = []): string {
  const lines = ["island,commodity,store,buy_price,buy_quantity,sell_price,sell_quantity"];
  GOODS.forEach((g, i) => {
    for (let n = 0; n < 20; n++) lines.push(`${n % 2 ? "Pretend Island" : "Bogus Island"},${g},"Madeup Goods, Shed ${n}",3,1001,${none.includes(g) ? "0,0" : `${(at[g] ?? base(i)) + (n % 2 ? 30 : 0)},500`}`);
    lines.push(`Bogus Island,${g},Joke Price Shed,0,0,1,0`, `Bogus Island,${g},Nearly Free Shed,0,0,1,3`);
  });
  return none.length ? lines.filter((l) => !(l.includes("Nearly Free") && none.some((g) => l.includes(`,${g},`)))).join("\n") : lines.join("\r\n");
}
function setup() {
  const raw = new Database(":memory:");
  for (const f of readdirSync(new URL("../migrations/", import.meta.url)).sort()) raw.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8"));
  const statement = (sql: string, params: unknown[] = []): DbStatement => ({
    bind: (...values) => statement(sql, values), first: async () => (raw.prepare(sql).get(...params) as never) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...params) as never[] }), run: async () => ({ meta: { changes: raw.prepare(sql).run(...params).changes } }),
  });
  return { raw, db: { prepare: (sql) => statement(sql), batch: async (all) => { for (const s of all) await s.run(); } } as Db };
}
const at = (day: string, time: string) => Date.parse(`${day}T${time}:00Z`) / 1000;
afterEach(() => vi.unstubAllGlobals());

describe("the day's prices", () => {
  it("keeps the usual low price, not a joke price, and never a shoppe's name", () => {
    const d = marketDay(csv({}, ["Mangos"]), "2026-12-29")!;
    expect(d.goods.Limes).toEqual([20, 21]); expect(d.goods.Mangos).toEqual([0, 0]);
    expect(d.places.Limes).toEqual(["Bogus Island", 1, "Pretend Island", 50]);
    expect(JSON.stringify(d)).not.toMatch(/Shed|Madeup/);
    expect(marketDay("<html>nope</html>", "2026-12-29")).toBeNull(); expect(marketDay("", "2026-12-29")).toBeNull();
  });
  it("asks each ocean once a day, at most three times when it doesn't answer, and not at all when the admin stopped it", async () => {
    const { db, raw } = setup(), asked: string[] = []; let ok = false;
    vi.stubGlobal("fetch", async (url: string) => { asked.push(url); return ok ? new Response(csv()) : new Response("busy", { status: 503 }); });
    await marketLook(db, at("2026-12-29", "09:00")); await marketLook(db, at("2026-12-29", "10:05")); expect(asked).toHaveLength(0);
    for (const h of [10, 11, 12, 13]) await marketLook(db, at("2026-12-29", `${h}:15`));
    expect(asked).toEqual(Array(3).fill("https://emerald.puzzlepirates.com/yoweb/econ/buysell.wm"));
    expect(await marketNote(db)).toContain("Emerald, no answer yet");
    ok = true; asked.length = 0; raw.prepare("INSERT INTO market_days (ocean, day) VALUES ('Jade', '2025-01-01')").run();
    for (const h of [10, 11]) for (const m of ["00", "15", "30", "45"]) await marketLook(db, at("2026-12-30", `${h}:${m}`));
    expect(asked).toHaveLength(4); expect(raw.prepare("SELECT COUNT(*) AS n FROM market_days WHERE ocean = 'Jade'").get()).toEqual({ n: 0 });
    expect((await marketDays(db, "Emerald", at("2026-12-31", "10:00"))).map((d) => d.day)).toEqual(["2026-12-30"]);
    expect(await marketDays(db, "Emerald", at("2027-01-05", "10:00"))).toEqual([]);
    raw.prepare("INSERT INTO phone_market (ocean, at, note) VALUES ('*', 1, 'stopped')").run(); asked.length = 0;
    await marketLook(db, at("2026-12-31", "10:15")); expect(asked).toHaveLength(0);
  });
});

describe("the market column", () => {
  const today = marketDay(csv({ Iron: 45, Wood: 20 }, ["Mangos", "Stone"]), "2026-12-29")!, before = marketDay(csv(), "2026-12-22")!;
  const paper = (days: MarketDay[], seed: number) => pressEdition({ ocean: "Emerald", day: "2026-12-29", now: Date.now(), head: "", note: "", news: { results: [], seen: true }, pages: [], market: days }, seed).issue;
  it("says what went up and down since about a week ago", () => {
    for (let seed = 1; seed < 300; seed++) {
      const issue = paper([today, before], seed), list = issue.edition!.market!.list, html = issuePage(issue, "abc234", new Set(), null);
      expect(list.filter((m) => m.way === "up").map((m) => [m.item, m.fact])).toEqual([["Iron", "30 to 45 PoE, up 50% since December 22"]]);
      expect(list.filter((m) => m.way === "down").map((m) => [m.item, m.fact])).toEqual([["Wood", "40 to 20 PoE, down 50% since December 22"]]);
      expect(list[0].item).toMatch(/Iron|Wood/); if (/Iron|Wood\b/.test(issue.head)) expect(issue.head).toContain(list[0].item);
      expect(new Set(list.map((m) => m.item)).size).toBe(list.length); expect(list.every((m) => m.text && m.fact)).toBe(true);
      expect(html).not.toMatch(/\{\w+\}|\[\[|undefined|NaN|Infinity/);
    }
  });
  it("never has gems or fruit in it, also not in a paper from before that rule, and says if a price is the ocean's or an island's", () => {
    for (const g of ["Amber gems", "Lapis lazuli gems", "Rubies", "Pearls", "Emeralds", "Limes", "Mangos", "Passion fruit", "Rambutan"]) expect(isRandom(g), g).toBe(true);
    for (const g of ["Emerald paint", "Lime cloth", "Lime dye", "Banana paint", "Gold nuggets", "Elderberries", "Iron"]) expect(isRandom(g), g).toBe(false);
    const wild = marketDay(csv({ Limes: 90, Rubies: 9, Bananas: 900 }, ["Mangos"]), "2026-12-29")!, seen = new Set<string>();
    wild.places.Hemp = ["Bogus Island", 20, "Pretend Island", 50]; wild.places.Limes = ["Bogus Island", 20, "Pretend Island", 50];
    for (let seed = 1; seed < 300; seed++) {
      const issue = paper([wild, before], seed), list = issue.edition!.market!.list; list.forEach((m) => seen.add(whereOf(m.fact)));
      expect(list.filter((m) => isRandom(m.item))).toEqual([]); expect(issue.head).not.toMatch(/Limes|Rubies|Bananas/);
    }
    expect([...seen].sort()).toEqual(["Two islands", "Whole ocean"]);
    const issue = paper([today, before], 1); issue.edition!.market!.list = [["Quartz gems", "Nobody is selling any"], ["Iron", "30 to 45 PoE"], ["Wood", "From 20 PoE at Bogus Island, from 50 at Pretend Island"]].map(([item, fact]) => ({ way: "", item, fact, text: "Joke." }));
    const html = issuePage(issue, "abc234", new Set(), null);
    expect(html).not.toContain("Quartz"); expect(html).toContain("Whole ocean: 30 to 45 PoE"); expect(html).toContain("Two islands: from 20 PoE at Bogus Island, from 50 at Pretend Island");
  });
  it("doesn't tell a rise or fall again, until the price has moved since the paper that told it", () => {
    const day = (d: string, at: Record<string, number>) => marketDay(csv(at), d)!, heads = new Set<string>();
    const days = [day("2027-01-01", { Iron: 45, Wood: 30, Weld: 200 }), day("2026-12-31", { Iron: 45, Wood: 20, Weld: 200 }), day("2026-12-25", {})];
    const told = [{ day: "2026-12-31", list: [{ way: "up", item: "Iron" }, { way: "down", item: "Wood" }, { way: "", item: "Weld" }, { way: "", item: "Kraken's blood" }] }];
    for (let seed = 1; seed < 300; seed++) {
      const issue = pressEdition({ ocean: "Emerald", day: "2027-01-01", now: Date.now(), head: "", note: "", news: { results: [], seen: true }, pages: [], market: days, told }, seed).issue, list = issue.edition!.market!.list;
      heads.add(issue.head); expect(issue.edition!.market!.day).toBe("2027-01-01");
      // Iron stands still since it was told. Wood rose since. Weld was only in the small talk, so its rise is new
      expect(list.filter((m) => m.way).map((m) => `${m.item}: ${m.fact}`).sort()).toEqual(["Weld: 130 to 200 PoE, up 54% since December 25", "Wood: 20 to 30 PoE, up 50% since December 31"]);
      expect(list.map((m) => m.item)).not.toContain("Kraken's blood");
    }
    expect([...heads].join()).not.toContain("Iron"); expect([...heads].join()).toContain("Weld");
  });
  it("has something to say on the first day, without rises or falls, and no column without prices", () => {
    const list = paper([today], 3).edition!.market!.list;
    expect(list.length).toBeGreaterThan(1); expect(list.every((m) => m.way === "")).toBe(true);
    expect(paper([today, marketDay(csv(), "2026-11-20")!], 3).edition!.market!.list.every((m) => m.way === "")).toBe(true);
    const none = paper([], 3); expect(none.edition!.market).toBeUndefined(); expect(issuePage(none, "abc234", new Set(), null)).not.toContain("At the market");
  });
  it("leads to the market page, on the day of its prices, unless the paper kept no day", () => {
    const o = paper([today], 3), at = o.edition!.market!.day!, page = issuePage(o, "abc234", new Set(), null), links = page.match(/\/market\/emerald\/[a-z-]+\?at=\d{4}-\d\d-\d\d/g)!;
    expect(links.length).toBeGreaterThan(1); expect(links.every((l) => l.endsWith(at))).toBe(true); expect(page).toContain(`href="/market/emerald?at=${at}"`);
    delete o.edition!.market!.day; expect(issuePage(o, "abc234", new Set(), null)).not.toContain("/market/");
  });
  it("tells a record only after a month of days", () => {
    const old = Array.from({ length: 40 }, (_, i) => ({ ...before, day: new Date(Date.parse("2026-12-28") - i * 86_400_000).toISOString().slice(0, 10) }));
    const low = { ...before, day: "2026-12-29", goods: { ...before.goods, Hemp: [89, 20] as [number, number] } };
    const facts = (days: MarketDay[]) => new Set(Array.from({ length: 30 }, (_, s) => paper(days, s + 1).edition!.market!.list).flat().map((m) => m.fact));
    expect([...facts([low, ...old])]).toContain("89 PoE, the lowest in 40 days");
    expect([...facts([low, ...old.slice(0, 20)])].join()).not.toContain("lowest");
  });
});
